// src/areas/events/api.ts
//
// The events area's calls to the site's API: tournaments and their setup,
// directors, the manage page, the US Chess rating report, event
// announcements, news posts and the club news feed, and state champions.
//
// Moved whole from src/lib/api.ts by scripts/split-api.ts, following
// scripts/moves/api-split.json. src/lib/api.ts re-exports everything here,
// so pages and components may keep importing from '@/lib/api'. A type
// another area owns is imported from that area's api.ts, never from
// '@/lib/api', which re-exports this file.

// Types only: a runtime import of the contracts would bring zod into the site
// bundle, which npm run check:bundle refuses.
import type { AdminNewsRow, ClearinghouseResponse, EventCancelAnswer, EventCancelState, CompletedTournamentLine, EventsResponse, NewsFeedResponse, PartnerEventResponse, ResultsResponse, SavedSection, Schedule, ScheduleRound, TournamentDetailResponse, TournamentListItem, TournamentManageResponse } from '@domain/contracts'
import { authHeaders, handleResponse } from '@/lib/http'
import type { ApiMyRegistration } from '@/areas/registration/api'
import type { ApiTournamentPairing, ApiStanding, ApiTournamentGame } from '@/areas/live/api'

export type TournamentStatus = 'upcoming' | 'active' | 'completed'

/**
 * One section as every endpoint that returns a tournament answers it
 * (savedSectionSchema in domain/contracts/events.ts): a row of
 * tournament_sections with its id, cap and prices under the field names the
 * pages always read. The entry rules follow lib/sectionRules: they come from
 * the name unless rulesSet is true. fees are the regular, early and late
 * prices to show; entryFee equals fees.regular.
 */
export type ApiTournamentSection = SavedSection

/**
 * A section while the setup wizard or the manage page edits it, and as they
 * send it back. One loaded from the server keeps its id, so a save matches it
 * by id and a renamed section keeps its entries and pairings; one added in
 * the form has only a name and a fee until it is saved. Echoed fees carrying
 * `regular` are ignored by the server (sectionSchema).
 */
export type ApiSectionDraft = Partial<ApiTournamentSection> & Pick<ApiTournamentSection, 'name' | 'entryFee'>

export interface ApiPrizeSlot {
  amount?: number
  label?: string
}

export interface ApiPrizeClass {
  label: string
  ratingMax?: number | null
  ratingMin?: number | null
  unratedOnly?: boolean
  unratedOk?: boolean
  gradeMin?: number | null
  gradeMax?: number | null
  prizes: ApiPrizeSlot[]
}

export interface ApiSectionPrizes {
  place?: ApiPrizeSlot[]
  classes?: ApiPrizeClass[]
}

/** One player's prize, worked out by the server (functions/utils/events/prizes). */
export interface ApiPrizeAward {
  member_id: string
  section: string
  prize: string
  cash: number
  items: string[]
}

/**
 * A tournament as GET /api/tournaments returns it (tournamentListItemSchema):
 * every column of tournaments, the live sections with their ids, the round
 * schedule as a list, and the club's name and colour from the join.
 * custom_details stays the stored JSON text on this endpoint. created_by,
 * keep_apart, report_settings and review_notified_at come only on the rows
 * of events the viewer manages.
 */
export type ApiTournamentListItem = TournamentListItem

/** A completed event as the current list lines it: id, name, date, draft or not, club, and its creator for a manager. */
export type ApiCompletedTournamentLine = CompletedTournamentLine

/**
 * One round of the main schedule as every tournament answer gives it in
 * round_schedule (scheduleRoundSchema): the round number and the date and
 * time text the setup wrote, '' when not set. The manage page sends the
 * same shape back as roundSchedule.
 */
export type ApiRoundScheduleItem = ScheduleRound

/**
 * A live schedule of a tournament (scheduleSchema): the main one, and any
 * schedule that merges into it at mergeRound. Every tournament answer
 * carries them in `schedules`; no page reads them yet.
 */
export type ApiSchedule = Schedule

export interface ApiCustomDetail {
  title: string
  body: string
  color?: string | null
  image_url?: string | null
  region?: string | null
}

/**
 * A tournament as the event page (GET /api/tournaments/[id]) and the manage
 * page (GET /api/admin/tournaments/[id]/manage) load it
 * (tournamentDetailSchema): the list item's columns without the club join,
 * with custom_details read into a list and round_schedule the main
 * schedule's rounds. Only the event page gets waitlist_count. The contract
 * promises custom_details only as objects; this is the shape the setup form
 * writes into it. The event page gets created_by, keep_apart,
 * report_settings and review_notified_at only when the viewer manages the
 * event; the manage page always gets them.
 */
export type ApiTournamentDetail = Omit<TournamentDetailResponse['tournament'], 'waitlist_count' | 'custom_details'> & {
  waitlist_count?: number
  custom_details: ApiCustomDetail[]
  /** Places taken, for an event with a limit; getTournament carries it over from the answer. */
  seats_taken?: number
}

export interface ApiRosterPlayer {
  member_id: string
  section: string
  withdrawn_at: string | null
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
}

export interface ApiNewsItem {
  id: string
  club_id: string
  club_name: string
  club_color: string | null
  title: string
  news_date: string
  excerpt: string
}

/**
 * The tournament feed, LCA events and partner events together, to come (upcoming true) or all of them. The body as
 * the server sends it, read without a check of the status, as the pages that ask for it always have. With view 'home'
 * the server sends only the rows the homepage can show.
 */
export async function getClearinghouse(upcoming: boolean, view?: 'home'): Promise<ClearinghouseResponse> {
  const response = await fetch(`/api/clearinghouse?upcoming=${upcoming}${view ? `&view=${view}` : ''}`)
  return response.json()
}

/**
 * The events list (GET /api/events): the LCA's listed events and the partners' listings in one shape. `query` is
 * the filter text domain/events/discovery.ts's apiQueryString writes, "" or "?when=weekend&type=blitz".
 */
export async function getEvents(query: string, signal?: AbortSignal): Promise<EventsResponse> {
  const response = await fetch(`/api/events?${query.replace(/^\?/, '')}`, { signal })
  return handleResponse<EventsResponse>(response)
}

/** One partner listing for its page, /tournaments/p/:slug, with the other events in its city. A slug that is not one throws the server's 404. */
export async function getPartnerEvent(slug: string, signal?: AbortSignal): Promise<PartnerEventResponse> {
  const response = await fetch(`/api/events/partner/${encodeURIComponent(slug)}`, { signal })
  return handleResponse<PartnerEventResponse>(response)
}

/** What the News page reads (WS10): Latest, Recent tournaments and From the clubs, under the filters in the address. */
export async function getNewsFeed(filters: { source?: string; category?: string; year?: number | null; cursor?: string | null } = {}): Promise<NewsFeedResponse> {
  const query = new URLSearchParams()
  if (filters.source && filters.source !== 'all') query.set('source', filters.source)
  if (filters.category) query.set('category', filters.category)
  if (filters.year) query.set('year', String(filters.year))
  if (filters.cursor) query.set('cursor', filters.cursor)
  const response = await fetch(`/api/news?${query.toString()}`)
  return handleResponse<NewsFeedResponse>(response)
}

/** The results index: the finished LCA events of one year (the newest year with any when none is asked for). */
export async function getResults(filters: { year?: number | null; championshipOnly?: boolean } = {}): Promise<ResultsResponse> {
  const query = new URLSearchParams()
  if (filters.year) query.set('year', String(filters.year))
  if (filters.championshipOnly) query.set('type', 'championship')
  const response = await fetch(`/api/results?${query.toString()}`)
  return handleResponse<ResultsResponse>(response)
}

/** Content › News: every post with its source and state. */
export async function adminGetNews(): Promise<AdminNewsRow[]> {
  const response = await fetch('/api/admin/news', { headers: await authHeaders() })
  const data = await handleResponse<{ posts: AdminNewsRow[] }>(response)
  return data.posts
}

/** Promote to story: a mirrored Facebook post gets a headline, a category and a page of its own. */
export async function adminPromoteNews(id: string, body: { title: string; category: string; image?: string | null }): Promise<AdminNewsRow> {
  const response = await fetch(`/api/admin/news/${id}/promote`, { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body) })
  const data = await handleResponse<{ post: AdminNewsRow }>(response)
  return data.post
}

/** Hide a mirrored Facebook post on the site (Facebook is untouched), or put it back. */
export async function adminSetNewsHidden(id: string, hidden: boolean): Promise<AdminNewsRow> {
  const headers = await authHeaders()
  const response = hidden
    ? await fetch(`/api/admin/news/${id}/hide`, { method: 'POST', headers })
    : await fetch(`/api/admin/news/${id}/unhide`, { method: 'POST', headers })
  const data = await handleResponse<{ post: AdminNewsRow }>(response)
  return data.post
}

/** Aggregate club-news feed for the News page, newest first. */
export async function getNews(): Promise<ApiNewsItem[]> {
  const response = await fetch('/api/news')
  const data = await handleResponse<{ news: ApiNewsItem[] }>(response)
  return data.news
}

/**
 * The whole tournament list, as every page read it before the paging plan's fourth part. Signed out by default: the
 * listed events alone. With signedIn the request carries the sign-in, so the answer also holds the hidden drafts the
 * person may manage and, on the rows of the events they manage, the fields only managers get, created_by among them
 * (functions/api/tournaments.ts). No page reads it now: Admin and the Workspace read getCurrentTournaments, and the
 * completed events by getTournamentsByIds.
 */
export async function getTournaments(options: { signedIn?: boolean } = {}): Promise<ApiTournamentListItem[]> {
  const response = options.signedIn
    ? await fetch('/api/tournaments', { headers: await authHeaders() })
    : await fetch('/api/tournaments')
  const data = await handleResponse<{ tournaments: ApiTournamentListItem[] }>(
    response,
  )
  return data.tournaments
}

/**
 * The events not completed, in full, and a line for each completed one, newest first (GET /api/tournaments
 * ?status=current, the paging plan's fourth part): what Admin's and the Workspace's lists draw first, with the count of
 * the completed ones. signedIn as getTournaments takes it.
 */
export async function getCurrentTournaments(options: { signedIn?: boolean } = {}): Promise<{
  tournaments: ApiTournamentListItem[]
  completed: ApiCompletedTournamentLine[]
}> {
  const response = options.signedIn
    ? await fetch('/api/tournaments?status=current', { headers: await authHeaders() })
    : await fetch('/api/tournaments?status=current')
  const data = await handleResponse<{ tournaments: ApiTournamentListItem[]; completed?: ApiCompletedTournamentLine[] }>(response)
  return { tournaments: data.tournaments, completed: data.completed ?? [] }
}

/** These events in full, newest first, as the list gives them to the reader (GET /api/tournaments?ids=, at most 50). */
export async function getTournamentsByIds(ids: readonly string[], options: { signedIn?: boolean } = {}): Promise<ApiTournamentListItem[]> {
  const url = `/api/tournaments?ids=${ids.map(encodeURIComponent).join(',')}`
  const response = options.signedIn ? await fetch(url, { headers: await authHeaders() }) : await fetch(url)
  const data = await handleResponse<{ tournaments: ApiTournamentListItem[] }>(response)
  return data.tournaments
}

export async function getTournament(id: string): Promise<{
  tournament: ApiTournamentDetail
  roster: ApiRosterPlayer[]
  pairings: ApiTournamentPairing[]
  standings: ApiStanding[]
  /** Published once the event is finished. */
  prizes?: ApiPrizeAward[]
  myRegistration?: ApiMyRegistration | null
}> {
  // Signed in, the page also gets your own entry, and directors can preview
  // an event that isn't public yet. Signed out it's the plain public view.
  const response = await fetch(`/api/tournaments/${id}`, { headers: await authHeaders() })
  const data = await handleResponse<Awaited<ReturnType<typeof getTournament>> & { seats_taken?: number }>(response)
  const { seats_taken, ...rest } = data
  return seats_taken === undefined ? rest : { ...rest, tournament: { ...rest.tournament, seats_taken } }
}

export async function adminCreateTournament(body: {
  name: string
  location: string
  date: string
  entryFee: number
  venue?: string | null
  endDate?: string | null
  sections?: ApiSectionDraft[]
  rounds?: number
  maxPlayers?: number | null
  status?: TournamentStatus
  description?: string | null
  registrationDeadline?: string | null
  clubId?: string | null
  isRated?: boolean
  timeControl?: string | null
  registrationClosesAt?: string | null
  customDetails?: ApiCustomDetail[]
  /** Left out: on for an LCA-run event, off for a club-run one. */
  requiresLcaMembership?: boolean
}): Promise<Record<string, unknown>> {
  const response = await fetch('/api/admin/tournaments', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ tournament: Record<string, unknown> }>(
    response,
  )
  return data.tournament
}

/**
 * Single wrapper for PATCH /api/admin/tournaments/:id.
 * (Consolidates the former untyped `adminUpdateTournament` and
 * `adminUpdateTournamentFull`: same route, one typed body.)
 *
 * Every field is optional: the backend uses field-present semantics
 * (undefined = keep existing, explicit null = clear), so callers should
 * send ONLY the keys that changed.
 */
export async function adminUpdateTournament(
  id: string,
  body: {
    pairingSystem?: 'uscf' | 'fide'
    accelerated?: boolean
    keepApart?: 'family' | 'family_club' | 'none'
    isStateChampionship?: boolean
    /** US Chess upload details (areas/events/uschessUpload UploadSettings). */
    reportSettings?: Record<string, unknown> | null
    name?: string
    location?: string
    venue?: string | null
    date?: string
    endDate?: string | null
    entryFee?: number
    /**
     * Every section, in order. Each one loaded from the server keeps its id,
     * so a renamed section keeps its entries and pairings; a section left
     * out is removed, which the server refuses while it has entries.
     */
    sections?: ApiSectionDraft[]
    rounds?: number
    maxPlayers?: number | null
    status?: TournamentStatus
    description?: string | null
    registrationDeadline?: string | null
    isRated?: boolean
    isVisible?: boolean
    roundSchedule?: ApiRoundScheduleItem[]
    registrationClosesAt?: string | null
    customDetails?: ApiCustomDetail[]
    timeControl?: string | null
    earlyDeadline?: string | null
    earlyDiscount?: number | null
    lateAfter?: string | null
    lateFee?: number | null
    /**
     * Whether entering needs an LCA membership. Only an LCA admin or the
     * organizing club's rep may send it; it cannot be false on an event
     * with no club.
     */
    requiresLcaMembership?: boolean
    /** lca_admin only; null detaches the event from its club. */
    clubId?: string | null
  },
): Promise<Record<string, unknown>> {
  const response = await fetch(`/api/admin/tournaments/${id}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ tournament: Record<string, unknown> }>(
    response,
  )
  return data.tournament
}

export interface ApiTournamentDirector {
  tournament_id: string
  member_id: string
  assigned_at: string
  full_name: string
  /** null when the server leaves it out: a regional representative running the event through the seat alone. */
  email: string | null
}

export async function adminGetTournamentDirectors(
  tournamentId: string,
): Promise<ApiTournamentDirector[]> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/directors`,
    { headers: await authHeaders() },
  )
  const data = await handleResponse<{ directors: ApiTournamentDirector[] }>(
    response,
  )
  return data.directors
}

/** A name search for whoever may assign this event's directors: names, with a US Chess ID only between two of one name. */
export async function adminFindDirectorByName(
  tournamentId: string,
  text: string,
): Promise<Array<{ id: string; full_name: string; uscf_id?: string }>> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/directors?find=${encodeURIComponent(text)}`,
    { headers: await authHeaders() },
  )
  const data = await handleResponse<{ members: Array<{ id: string; full_name: string; uscf_id?: string }> }>(response)
  return data.members
}

export async function adminAssignTournamentDirector(
  tournamentId: string,
  memberId: string,
): Promise<ApiTournamentDirector[]> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/directors`,
    {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ memberId }),
    },
  )
  const data = await handleResponse<{ directors: ApiTournamentDirector[] }>(
    response,
  )
  return data.directors
}

export async function adminRemoveTournamentDirector(
  tournamentId: string,
  memberId: string,
): Promise<ApiTournamentDirector[]> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/directors`,
    {
      method: 'DELETE',
      headers: await authHeaders(),
      body: JSON.stringify({ memberId }),
    },
  )
  const data = await handleResponse<{ directors: ApiTournamentDirector[] }>(
    response,
  )
  return data.directors
}

export interface ApiManageRosterPlayer {
  registration_id: string
  member_id: string
  section: string
  payment_status: string
  bye_rounds: number[]
  withdrawn_at: string | null
  checked_in_at: string | null
  full_name: string
  uscf_id: string | null
  uscf_rating: number | null
  waitlisted_at?: string | null
  grade?: string | null
  uscf_expiration?: string | null
}

export async function adminGetTournamentManage(tournamentId: string) {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/manage`, {
    headers: await authHeaders(),
  })
  return handleResponse<{
    tournament: ApiTournamentDetail
    roster: ApiManageRosterPlayer[]
    games: ApiTournamentGame[]
    standings: ApiStanding[]
    prizes?: ApiPrizeAward[]
    directors: Array<{ member_id: string; full_name: string; email: string | null }>
    /** Who may move the event through the LCA admins' wait, answered only while REGION_EVENTS_ON is set on the server. */
    approval?: TournamentManageResponse['approval']
  }>(response)
}

// ── US Chess rating report ───────────────────────────────────────

export interface ApiRatingReportRound {
  round: number
  code: 'W' | 'L' | 'D' | 'X' | 'F' | 'B' | 'H' | 'U'
  opponentPairingNum: number | null
  color: 'W' | 'B' | null
}

export interface ApiRatingReportPlayer {
  pairingNum: number
  name: string
  uscfId: string | null
  /** The player's state as US Chess holds it (two letters), or null when it is not known. */
  state: string | null
  preRating: number | null
  score: number
  rounds: ApiRatingReportRound[]
}

export interface ApiRatingReport {
  tournament: {
    name: string
    startDate: string
    endDate: string
    location: string
    rounds: number
    timeControl?: string | null
  }
  /** For the US Chess upload files: saved details and suggestions. */
  upload?: {
    settings: unknown
    suggested: {
      chiefTdId: string
      chiefTdName: string
      assistantTdId: string
      city: string
      state: string
      zip: string
      /** The USCF IDs of the directors after the first two, separated by commas. */
      otherTdIds: string
    }
  }
  sections: Array<{
    name: string
    /** The section's own time control, else the event's, as typed. */
    timeControl: string | null
    gradeMin: number | null
    gradeMax: number | null
    players: ApiRatingReportPlayer[]
  }>
  /** What stops the report being sent to US Chess. */
  validationErrors: string[]
  /** What to check first, which does not stop it. */
  warnings: string[]
}

export async function adminGetRatingReport(
  tournamentId: string,
): Promise<ApiRatingReport> {
  const response = await fetch(
    `/api/admin/tournaments/${tournamentId}/rating-report`,
    { headers: await authHeaders() },
  )
  return handleResponse(response)
}

/** What a send to an event's entrants came to: its counts, and the plain words the page shows. */
export interface ApiEntrantSendCounts {
  sent: number
  failed: number
  /** Still to go: the five-minute run sends them. */
  left: number
  total: number
  words: string
}

/** The event's last send to its entrants, or null when there has been none. */
export async function adminLastAnnouncement(
  tournamentId: string,
): Promise<{ last: (ApiEntrantSendCounts & { subject: string; sending: boolean; startedAt: string }) | null }> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/announce`, {
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

export async function adminAnnounce(
  tournamentId: string,
  body: { subject: string; body: string },
): Promise<ApiEntrantSendCounts> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/announce`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse(response)
}

export async function adminDeleteTournament(tournamentId: string): Promise<void> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  return handleResponse(response)
}

// ── Cancelling an event (the cancelEvent switch) ────────────────────────────

/** An event's cancellation as it stands: when, the paid entries to refund, and who can be emailed. */
export async function getEventCancel(tournamentId: string): Promise<EventCancelState> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/cancel`, { headers: await authHeaders() })
  return handleResponse<EventCancelState>(response)
}

/** Cancels the event: marks it, closes registration and emails its entrants. Deletes nothing. */
export async function cancelEvent(tournamentId: string, body: { confirmName: string; note?: string }): Promise<EventCancelAnswer> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/cancel`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  return handleResponse<EventCancelAnswer>(response)
}

/** Restores a cancelled event. Registration stays closed and nobody is emailed. */
export async function restoreEvent(tournamentId: string): Promise<EventCancelState> {
  const response = await fetch(`/api/admin/tournaments/${tournamentId}/cancel`, { method: 'DELETE', headers: await authHeaders() })
  return handleResponse<EventCancelState>(response)
}

// ── LCA news posts ──────────────────────────────────────────────────────────

export interface ApiPost {
  id: string
  slug: string
  title: string
  summary: string
  /** Only on the single-post and admin responses. */
  body_html?: string
  image_url: string | null
  link_url: string | null
  link_label: string | null
  status?: 'draft' | 'published'
  pinned: number
  published_at: string | null
  updated_at?: string
  /** A story promoted from a Facebook post: where it was first posted. */
  facebook_url?: string | null
  /** The last day the post shows on the public lists (YYYY-MM-DD); on the admin responses only. */
  active_until?: string | null
  /** True for a published post the public lists no longer show; on the admin responses only. */
  expired?: boolean
}

export interface ApiPostInput {
  title?: string
  slug?: string
  summary?: string
  bodyHtml?: string
  linkUrl?: string | null
  linkLabel?: string | null
  status?: 'draft' | 'published'
  pinned?: boolean
  publishedAt?: string | null
  /** The last day to show on the public lists (YYYY-MM-DD); null for 30 days after the post's date. */
  activeUntil?: string | null
}

export async function getPosts(limit = 20): Promise<ApiPost[]> {
  const response = await fetch(`/api/posts?limit=${limit}`)
  const data = await handleResponse<{ posts: ApiPost[] }>(response)
  return data.posts
}

export async function getPost(slug: string): Promise<ApiPost> {
  const response = await fetch(`/api/posts/${encodeURIComponent(slug)}`)
  const data = await handleResponse<{ post: ApiPost }>(response)
  return data.post
}

export async function adminGetPosts(): Promise<ApiPost[]> {
  const response = await fetch('/api/admin/posts', { headers: await authHeaders() })
  const data = await handleResponse<{ posts: ApiPost[] }>(response)
  return data.posts
}

export async function adminGetPost(id: string): Promise<ApiPost> {
  const response = await fetch(`/api/admin/posts/${id}`, { headers: await authHeaders() })
  const data = await handleResponse<{ post: ApiPost }>(response)
  return data.post
}

export async function adminCreatePost(body: ApiPostInput): Promise<ApiPost> {
  const response = await fetch('/api/admin/posts', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ post: ApiPost }>(response)
  return data.post
}

export async function adminUpdatePost(id: string, body: ApiPostInput): Promise<ApiPost> {
  const response = await fetch(`/api/admin/posts/${id}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  const data = await handleResponse<{ post: ApiPost }>(response)
  return data.post
}

export async function adminDeletePost(id: string): Promise<void> {
  const response = await fetch(`/api/admin/posts/${id}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  await handleResponse(response)
}

export async function adminUploadPostImage(id: string, blob: Blob): Promise<{ imageUrl: string }> {
  const headers = await authHeaders()
  const response = await fetch(`/api/admin/posts/${id}/image`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'image/jpeg' },
    body: blob,
  })
  return handleResponse(response)
}

export async function adminRemovePostImage(id: string): Promise<void> {
  const response = await fetch(`/api/admin/posts/${id}/image`, {
    method: 'DELETE',
    headers: await authHeaders(),
  })
  await handleResponse(response)
}

// ── State champions ────────────────────────────────────────────────────────

export interface ApiChampion {
  id: string
  year: number
  title: string
  champion: string
  notes: string | null
  tournament_id: string | null
  tournament_name: string | null
  /** Which list the row is on: the state championship or the scholastic sections. */
  kind: 'state' | 'scholastic'
  /** A photo of the champion, or null. */
  photo_url: string | null
  /** When the row was entered; the Champions tab's "Last updated" reads the newest. */
  created_at?: string | null
  /** The event's own results page (its standings) when the event is finished and in the archive, else null. */
  results_id?: string | null
}

export interface ApiChampionshipEvent {
  id: string
  name: string
  date: string
  end_date: string | null
  location: string
  status: TournamentStatus
}

export async function getChampions(): Promise<{ champions: ApiChampion[]; upcoming: ApiChampionshipEvent[] }> {
  const response = await fetch('/api/champions')
  return handleResponse(response)
}

export type ChampionInput = {
  year: number | string
  title: string
  champion: string
  notes?: string | null
  tournamentId?: string | null
  kind?: 'state' | 'scholastic'
  photoUrl?: string | null
}

export async function adminAddChampions(rows: ChampionInput[]): Promise<{ added: number }> {
  const response = await fetch('/api/admin/champions', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify(rows.length === 1 ? rows[0] : { rows }),
  })
  return handleResponse(response)
}

export async function adminUpdateChampion(id: string, body: Partial<ChampionInput>): Promise<void> {
  const response = await fetch(`/api/admin/champions/${id}`, {
    method: 'PATCH',
    headers: await authHeaders(),
    body: JSON.stringify(body),
  })
  await handleResponse(response)
}

export async function adminDeleteChampion(id: string): Promise<void> {
  const response = await fetch(`/api/admin/champions/${id}`, { method: 'DELETE', headers: await authHeaders() })
  await handleResponse(response)
}
