// functions/utils/admin/queue.ts
//
// The merged Needs attention queue (WS08, the admin home): one list over every
// source an LCA admin has to look at, each row with its source in words, what
// it is about, when it began to wait and where to open it. A ticket of a kind
// (a listing report, an event report, a payout request) is counted once, under
// its own source, and never under open support tickets.
//
// Read only. The queue stores nothing of its own: a row stays until the thing
// it points at is resolved where it lives (a ticket answered, a report
// handled, a failed run marked seen). Owners, assigning and the weekday email
// need tables that do not exist yet and are not built here.
//
// Plain SQL over D1's prepare and bind. Every query is bounded, and no row
// carries an email address.

/**
 * Set: turned on with adminHome in src/lib/features.ts, in the same change; test/unit/admin-home-switch.test.ts holds the two equal.
 * Nothing in the code reads this constant yet, so it changes no behavior of its own: the queue's rows are built from the data
 * whatever it says, and the notices that go by email today (the D22 notice, a payout request, a representative's club event
 * to approve, a club report at 14 days, a rep request while a seat is open) still go by email, as before. The morning email
 * about Needs attention (./queueNotice.ts) is a separate, additional message.
 */
export const ADMIN_HOME_ON = true

/** The sources, in the order the queue breaks a tie. */
export const QUEUE_KINDS = [
  'automation_failure',
  'email_failure',
  'approval',
  'support',
  'board_ticket',
  'club_report',
  'rep_request',
  'listing_report',
  'event_report',
  'payout_request',
  'payment_review',
] as const

export type QueueKind = (typeof QUEUE_KINDS)[number]

/** Each source in words, as a row and a tile name it. */
export const QUEUE_SOURCE_WORDS: Readonly<Record<QueueKind, string>> = {
  automation_failure: 'Automation',
  email_failure: 'Failed email',
  approval: 'Club event to approve',
  support: 'Support ticket',
  board_ticket: 'Board inbox',
  club_report: 'Club report',
  rep_request: 'Rep request',
  listing_report: 'Listing problem',
  event_report: 'Event report',
  payout_request: 'Payout account',
  payment_review: 'Payment held for review',
}

/** One row of the queue. */
export interface QueueItem {
  kind: QueueKind
  /** Unique within its kind. */
  id: string
  source: string
  title: string
  /** One plain line; never an address. */
  detail: string | null
  /** When it began to wait, as the database stores a time (UTC). */
  since: string
  /** Where an admin opens it. */
  href: string
}

/** Days a club report waits before it reaches the queue (WS09's clock). */
export const CLUB_REPORT_DAYS = 14

/** Days a failed campaign send stays in the queue. */
export const EMAIL_FAILURE_DAYS = 14

/** The most rows one source puts in the queue. */
const PER_SOURCE_LIMIT = 100

interface Row {
  id: string | number
  title: string | null
  detail: string | null
  since: string
}

function rows(kind: QueueKind, found: Row[], href: (id: string) => string): QueueItem[] {
  return found.map((r) => ({
    kind,
    id: String(r.id),
    source: QUEUE_SOURCE_WORDS[kind],
    title: (r.title ?? '').trim() || QUEUE_SOURCE_WORDS[kind],
    detail: r.detail,
    since: r.since,
    href: href(String(r.id)),
  }))
}

/**
 * The queue, oldest first. `eventReports` is false for anyone who is not an LCA admin: an event report is about a
 * member-created event and is for LCA admins alone. `automations` is the failed or missed runs the health read found.
 */
export async function loadQueue(
  db: D1Database,
  options: { eventReports: boolean; automations: { job: string; label: string; since: string; detail: string | null }[] },
): Promise<QueueItem[]> {
  const out: QueueItem[] = []

  const tickets = (where: string, kind: QueueKind, href: (id: string) => string, binds: unknown[] = []) =>
    db
      .prepare(
        `SELECT id, subject AS title, NULL AS detail, created_at AS since
         FROM support_tickets
         WHERE status IN ('open', 'in_progress') AND ${where}
         ORDER BY created_at ASC LIMIT ${PER_SOURCE_LIMIT}`,
      )
      .bind(...binds)
      .all<Row>()
      .then((r) => rows(kind, r.results, href))

  const supportHref = (id: string) => `/admin/support?ticket=${encodeURIComponent(id)}`
  const [support, board, listing, event, payout] = await Promise.all([
    tickets('kind IS NULL AND seat_id IS NULL', 'support', supportHref),
    tickets('kind IS NULL AND seat_id IS NOT NULL', 'board_ticket', supportHref),
    tickets("kind = 'listing_report'", 'listing_report', supportHref),
    options.eventReports ? tickets("kind = 'event_report'", 'event_report', supportHref) : Promise.resolve([] as QueueItem[]),
    tickets("kind = 'payout_request'", 'payout_request', supportHref),
  ])
  out.push(...support, ...board, ...listing, ...event, ...payout)

  const failedSends = await db
    .prepare(
      `SELECT c.id AS id, c.subject AS title,
              COUNT(r.id) || ' of ' || c.total_recipients || ' messages did not send' AS detail,
              c.created_at AS since
       FROM email_campaigns c JOIN email_campaign_recipients r ON r.campaign_id = c.id
       WHERE r.status = 'failed' AND c.created_at >= datetime('now', ?)
       GROUP BY c.id
       ORDER BY c.created_at ASC LIMIT ${PER_SOURCE_LIMIT}`,
    )
    .bind(`-${EMAIL_FAILURE_DAYS} days`)
    .all<Row>()
  out.push(...rows('email_failure', failedSends.results, () => '/admin/email'))

  const approvals = await db
    .prepare(
      `SELECT id, name AS title, NULL AS detail, approval_requested_at AS since
       FROM tournaments
       WHERE approval_requested_at IS NOT NULL AND approved_at IS NULL
       ORDER BY approval_requested_at ASC LIMIT ${PER_SOURCE_LIMIT}`,
    )
    .all<Row>()
  out.push(...rows('approval', approvals.results, (id) => `/admin/tournaments/${encodeURIComponent(id)}`))

  const clubReports = await db
    .prepare(
      `SELECT r.id AS id, COALESCE(c.name, 'A club') AS title, r.message AS detail, r.created_at AS since
       FROM club_reports r LEFT JOIN clubs c ON c.id = r.club_id
       WHERE r.status = 'open' AND r.created_at <= datetime('now', ?)
       ORDER BY r.created_at ASC LIMIT ${PER_SOURCE_LIMIT}`,
    )
    .bind(`-${CLUB_REPORT_DAYS} days`)
    .all<Row>()
  out.push(...rows('club_report', clubReports.results, () => '/admin/clubs'))

  const repRequests = await db
    .prepare(
      `SELECT q.id AS id, c.name AS title, m.full_name || ' asked to be named its rep' AS detail, q.created_at AS since
       FROM club_rep_requests q JOIN clubs c ON c.id = q.club_id JOIN members m ON m.id = q.member_id
       WHERE q.status = 'open'
       ORDER BY q.created_at ASC LIMIT ${PER_SOURCE_LIMIT}`,
    )
    .all<Row>()
  out.push(...rows('rep_request', repRequests.results, () => '/admin/clubs'))

  // A household order paid for but held: nothing is confirmed until an admin settles it (functions/utils/registration/householdOrders.ts).
  // Where the orders table is not there yet (a lagging migration) the source is empty, and the queue is as it was.
  const heldOrders = await db
    .prepare(
      `SELECT o.id AS id, 'Order ' || o.id AS title, o.review_reason AS detail, COALESCE(o.completed_at, o.created_at) AS since
       FROM registration_orders o
       WHERE o.status = 'review'
       ORDER BY since ASC LIMIT ${PER_SOURCE_LIMIT}`,
    )
    .all<Row>()
    .catch(() => ({ results: [] as Row[] }))
  out.push(...rows('payment_review', heldOrders.results, () => '/admin/household-orders'))

  for (const a of options.automations) {
    out.push({
      kind: 'automation_failure',
      id: a.job,
      source: QUEUE_SOURCE_WORDS.automation_failure,
      title: a.label,
      detail: a.detail,
      since: a.since,
      href: '/admin/site',
    })
  }

  // Oldest first; a tie keeps the order of the sources above.
  const rank = new Map(QUEUE_KINDS.map((k, i) => [k, i] as const))
  return out.sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : (rank.get(a.kind) ?? 0) - (rank.get(b.kind) ?? 0)))
}

/** How many rows each source holds. */
export function countByKind(items: readonly QueueItem[]): Record<QueueKind, number> {
  const counts = Object.fromEntries(QUEUE_KINDS.map((k) => [k, 0])) as Record<QueueKind, number>
  for (const i of items) counts[i.kind] += 1
  return counts
}
