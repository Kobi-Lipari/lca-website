// functions/utils/mail/lists.ts
//
// Who the LCA newsletter is for, written once, in SQL, so the email
// preferences endpoint (functions/api/mail/preferences/[token].ts) and the
// newsletter's send read the same rule. The lists' ids are in
// domain/mail/lists.ts. The newsletter's own reads and writes are here too
// (WS16 step 4): its counts and recent sends, the batch that makes a send
// (and, since page step 6, the batch that makes the send of the page's
// stored letter, sharing its three audience statements), and the stop. Every statement uses the audience clause at most
// once, in a subquery of its own, and binds a few values whatever the
// list's size.
//
// The newsletter's audience is the rule of decision 28 of the WS16 plan (D38
// and Q40): every address on an account with an active membership, once.
// "You need to be active to get the newsletter": the list itself is not
// widened. Since decision 85 the person sending may widen one send, to
// past members (since decision 86 every account whose membership is not
// active now) and to addresses typed in (SendChoice below); every such
// address meets the same three marks. A member row counts
// when its membership_status is 'active', its role is not 'guest' (a
// walk-in placeholder) and its email is a list address as isListAddress in
// domain/mail/address.ts reads one, here written as clauses from that
// file's own names. Each address is trimmed of the spaces JavaScript's
// trim() takes off, as normalizeAddress trims it, and its ASCII letters
// lowercased, which is all SQLite's lower() folds, so a family's one
// address is one address. A capital letter outside ASCII would not match;
// member addresses come from the sign-in service already lowercased. A
// choice never adds an address to the newsletter: an 'in' on it from
// someone outside the audience counts for nothing.
//
// Since WS16 part 3, change A (decision 96), the same helpers serve LCA
// tournament email, the list club tournament announcements go on, by its
// list id: its audience is the newsletter's, every active member unless
// they turn it off, widened for one send in the same ways. An 'out' is a
// choice on one list, so an 'out' on either never stops the other. The
// newsletter's own names stay, each a thin wrapper over its list-general
// helper.

import { EXAMPLE_DOMAINS, RESERVED_TOP_LEVEL_NAMES, SITE_DOMAIN } from '../../../domain/mail/address'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID, type Choice } from '../../../domain/mail/lists'
import { holdsTimeSql } from '../../../domain/mail/sendLater'
import { MAX_ANNOUNCEMENTS } from '../../../domain/mail/eventFacts'
import { STOPPED_WORDS, type CampaignEnv } from '../admin/campaigns'
import { requestCloseStatement, tellRequesters } from './announceClose'
import { auditId } from '../admin/auditId'
import { letterStateStatement, refusalOf, type Refusal, type StateRow } from './issues'

/**
 * The code points JavaScript's trim() takes off each end, which normalizeAddress trims and isSendableAddress's \s
 * refuses inside an address: ECMAScript's white space and line terminators. Tab, line feed, vertical tab, form feed,
 * carriage return, space, no-break space, the Ogham space mark, the en quad to the hair space, the line and paragraph
 * separators, the narrow no-break space, the medium mathematical space, the ideographic space and the byte order
 * mark. Written as numbers so that this file holds none of them.
 */
const SPACE_CODE_POINTS: readonly number[] = [
  9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279,
]

/** Those code points as one SQL string. */
const SPACES = `char(${SPACE_CODE_POINTS.join(', ')})`

/** The longest GLOB pattern D1 takes, in bytes of UTF-8. */
const GLOB_PATTERN_BYTES = 50

/** A code point's length in UTF-8. */
const utf8Bytes = (point: number) => (point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4)

/**
 * The code points in groups, in order, each small enough that '*[', the group and ']*' make a GLOB pattern D1 takes,
 * so an address is looked through for a space in two patterns rather than one D1 would refuse.
 */
const SPACE_GROUPS: readonly (readonly number[])[] = SPACE_CODE_POINTS.reduce<number[][]>((groups, point) => {
  const last = groups[groups.length - 1]
  const bytes = last ? last.reduce((sum, p) => sum + utf8Bytes(p), 4) : Infinity
  if (bytes + utf8Bytes(point) <= GLOB_PATTERN_BYTES) last.push(point)
  else groups.push([point])
  return groups
}, [])

/**
 * A member row's address as the mail tables keep it, trimmed and lowercased, the row aliased m. Exported for Admin's
 * "Add past members" (functions/api/admin/members/import.ts), which asks with the same spelling whether an address is
 * already on an account.
 */
export const MEMBER_ADDRESS = `lower(trim(m.email, ${SPACES}))`

/**
 * SQL that is true when the trimmed, lowercased address `address` stands for is a list address: one @ with something
 * in front of it, a dot in the part after it between two names, no space, no top-level name RFC 2606 reserves, and
 * neither the site's own domain nor a documentation name, at the name or under it. Names are matched with GLOB,
 * whose only wildcards, * ? and [, appear in none of them, and a space with one GLOB class for each group of
 * SPACE_GROUPS, since D1 refuses a GLOB pattern longer than 50 bytes and the class of every space is longer.
 */
export function listAddressSql(address: string): string {
  const domain = `substr(${address}, instr(${address}, '@') + 1)`
  const notAtOrUnder = (name: string) => `${domain} <> '${name}' AND ${domain} NOT GLOB '*.${name}'`
  return [
    `instr(${address}, '@') > 1`,
    `instr(${domain}, '@') = 0`,
    ...SPACE_GROUPS.map((group) => `${address} NOT GLOB ('*[' || char(${group.join(', ')}) || ']*')`),
    `${domain} GLOB '*.*'`,
    `${domain} NOT GLOB '.*'`,
    `${domain} NOT GLOB '*.'`,
    `${domain} NOT GLOB '*..*'`,
    ...RESERVED_TOP_LEVEL_NAMES.map((name) => `${domain} NOT GLOB '*.${name}'`),
    notAtOrUnder(SITE_DOMAIN),
    ...EXAMPLE_DOMAINS.map(notAtOrUnder),
  ].join(' AND ')
}

/** The member rows of the membership statuses given, by their own columns: one of them, no walk-in, a list address. */
const memberOf = (...statuses: readonly ('active' | 'expired' | 'none')[]) =>
  `m.membership_status IN (${statuses.map((s) => `'${s}'`).join(', ')}) AND m.role <> 'guest' AND m.email IS NOT NULL AND ${listAddressSql(MEMBER_ADDRESS)}`

/** The member rows the newsletter goes to, by their own columns: an active membership, no walk-in, a list address. */
const NEWSLETTER_MEMBER = memberOf('active')

/**
 * The member rows a widened send adds when asked, the past members: since decision 86 every account whose membership
 * is not active now, which the members table keeps as 'expired' (a membership that has ended, Group email's
 * "Expired") or 'none' (an account with no membership here, often a member on an older system; migration 0057, which
 * also turns any 'pending' into 'none'). Decision 85 took 'expired' alone. The same other rules; no cut-off in months.
 */
const ENDED_MEMBER = memberOf('expired', 'none')

/**
 * The newsletter's audience as a query of one column, address: every address on an account with an active
 * membership, trimmed and lowercased, once. WS16 step 4's send selects its recipients from it.
 */
export const NEWSLETTER_AUDIENCE_SQL = `SELECT DISTINCT ${MEMBER_ADDRESS} AS address FROM members m WHERE ${NEWSLETTER_MEMBER}`

/**
 * Each LCA list's member rows, by their own columns. LCA tournament email's are the newsletter's (decision 96): every
 * active member, the same walk-in and address rules.
 */
const LIST_MEMBERS: Readonly<Record<string, string>> = {
  [NEWSLETTER_LIST_ID]: NEWSLETTER_MEMBER,
  [TOURNAMENTS_LIST_ID]: NEWSLETTER_MEMBER,
}

/** A list's member rows; throws for a list with no audience written here. */
function membersOf(listId: string): string {
  const members = LIST_MEMBERS[listId]
  if (members === undefined) throw new Error('No audience is written for this list.')
  return members
}

/**
 * SQL that is true when the address `address` stands for, already trimmed and lowercased as mail_contacts keeps it,
 * is in a list's audience: for both of LCA's lists, some account with an active membership has it.
 */
export function inListAudienceSql(listId: string, address: string): string {
  return `EXISTS (SELECT 1 FROM members m WHERE ${MEMBER_ADDRESS} = ${address} AND ${membersOf(listId)})`
}

/** inListAudienceSql for the newsletter. */
export function inNewsletterAudienceSql(address: string): string {
  return inListAudienceSql(NEWSLETTER_LIST_ID, address)
}

/** Whether one address, as normalizeAddress writes it, is in a list's audience. One query. */
export async function inListAudience(db: D1Database, listId: string, address: string): Promise<boolean> {
  const row = await db.prepare(`SELECT ${inListAudienceSql(listId, '?1')} AS yes`).bind(address).first<{ yes: number }>()
  return row?.yes === 1
}

/** inListAudience for the newsletter. */
export async function inNewsletterAudience(db: D1Database, address: string): Promise<boolean> {
  return inListAudience(db, NEWSLETTER_LIST_ID, address)
}

// ── The newsletter's send ────────────────────────────────────────────────────

/** The choice that keeps a person off a list, typed by domain/mail/lists.ts, since no CHECK holds it in the table. */
const OUT: Choice = 'out'

/** Each list's audience, as a query of one column, address: LCA tournament email's is the newsletter's (decision 96). */
const AUDIENCES: Readonly<Record<string, string>> = { [NEWSLETTER_LIST_ID]: NEWSLETTER_AUDIENCE_SQL, [TOURNAMENTS_LIST_ID]: NEWSLETTER_AUDIENCE_SQL }

/**
 * Who one send of the newsletter reaches beyond its list (decision 85): the past members, when `alsoEnded` (the name
 * kept from decision 85; since decision 86 it takes in 'expired' and 'none', ENDED_MEMBER above), and `extras`, addresses typed in, already trimmed, lowercased and once each (typedAddresses in
 * ../admin/campaigns). The list alone is LIST_ALONE, and every statement and bind is then the send's as it was.
 */
export interface SendChoice {
  alsoEnded: boolean
  extras: readonly string[]
  /**
   * Sending later (decision 91): the member id of the LCA admin or President seat's holder who added `extras`, kept
   * with a letter's stored choice so the addresses are judged by that person at sending, not by whoever gave the time
   * last. Null or left out when there are none, or for a choice stored before it was kept, which then counts as not
   * allowed. The audience never reads it.
   */
  extrasBy?: string | null
}

export const LIST_ALONE: SendChoice = { alsoEnded: false, extras: [] }

const widened = (choice: SendChoice) => choice.alsoEnded || choice.extras.length > 0

/**
 * A list's audience for a choice, as a query of one column, address. The list alone is the list's own query. Widened,
 * the member rows of the list and, when asked, the past members' (ENDED_MEMBER), and the typed addresses, which come in
 * as one JSON array bound at `param` so that 200 of them bind one value, each held to the rule of a list address as a
 * member's is; once each.
 */
function audienceOf(listId: string, choice: SendChoice = LIST_ALONE, param = ''): string {
  const audience = AUDIENCES[listId]
  if (audience === undefined) throw new Error('No audience is written for this list.')
  if (!widened(choice)) return audience
  const own = membersOf(listId)
  const members = choice.alsoEnded ? `(${own}) OR (${ENDED_MEMBER})` : own
  const typed = choice.extras.length > 0 ? ` UNION SELECT e.value AS address FROM json_each(${param}) e WHERE ${listAddressSql('e.value')}` : ''
  return `SELECT DISTINCT ${MEMBER_ADDRESS} AS address FROM members m WHERE ${members}${typed}`
}

/** The typed addresses bound for audienceOf's `param`, when there are any. */
const extrasBind = (choice: SendChoice): string[] => (choice.extras.length > 0 ? [JSON.stringify(choice.extras)] : [])

/**
 * The words an untried row of a stopped newsletter is failed with, which the history shows. Since WS16 step 7 they are
 * written in functions/utils/admin/campaigns.ts, which fails a row put back on a stopped send with them too and which
 * the daily-emails worker runs, and given here under the same name.
 */
export { STOPPED_WORDS }

/**
 * The newsletter's audience counted: every address in it, those whose person turned the newsletter off, those who
 * stopped all optional mail, those on the do-not-send list, and those who will get the next send, which is what is
 * left of the audience after the other three. One address can be in more than one of the three, so they need not add
 * up.
 */
export interface NewsletterCounts {
  addresses: number
  turnedOff: number
  stoppedAll: number
  doNotSend: number
  willGet: number
}

/**
 * A list's counts now, for the list alone or, with `choice`, for one widened send, by the audience the send's own
 * statements read and the same three marks they leave out, so willGet is the number that send makes. Only an 'out' on
 * this list counts as turned off. One query.
 */
export async function listCounts(db: D1Database, listId: string, choice: SendChoice = LIST_ALONE): Promise<NewsletterCounts> {
  const row = await db
    .prepare(
      `WITH audience(address) AS (${audienceOf(listId, choice, '?3')}),
            marks AS (
              SELECT EXISTS (SELECT 1 FROM mail_contacts c JOIN mail_list_choices ch ON ch.contact_id = c.id
                              WHERE c.address = a.address AND ch.list_id = ?1 AND ch.choice = ?2) AS turned_off,
                     EXISTS (SELECT 1 FROM mail_contacts c WHERE c.address = a.address AND c.optional_off_at IS NOT NULL) AS stopped_all,
                     EXISTS (SELECT 1 FROM mail_do_not_send d WHERE d.address = a.address) AS dead
                FROM audience a)
       SELECT COUNT(*) AS addresses,
              COALESCE(SUM(turned_off), 0) AS turned_off,
              COALESCE(SUM(stopped_all), 0) AS stopped_all,
              COALESCE(SUM(dead), 0) AS dead,
              COALESCE(SUM(turned_off = 0 AND stopped_all = 0 AND dead = 0), 0) AS will_get
         FROM marks`,
    )
    .bind(listId, OUT, ...extrasBind(choice))
    .first<{ addresses: number; turned_off: number; stopped_all: number; dead: number; will_get: number }>()
  return {
    addresses: row?.addresses ?? 0,
    turnedOff: row?.turned_off ?? 0,
    stoppedAll: row?.stopped_all ?? 0,
    doNotSend: row?.dead ?? 0,
    willGet: row?.will_get ?? 0,
  }
}

/** listCounts for the newsletter. */
export async function newsletterCounts(db: D1Database, choice: SendChoice = LIST_ALONE): Promise<NewsletterCounts> {
  return listCounts(db, NEWSLETTER_LIST_ID, choice)
}

/** One newsletter send in the newsletter's own history. Its status is one of the three migration 0021's CHECK allows. */
export interface NewsletterSend {
  id: string
  subject: string
  totalRecipients: number
  sentCount: number
  failedCount: number
  skippedCount: number
  status: 'sending' | 'completed' | 'failed'
  createdAt: string
  completedAt: string | null
}

/**
 * What the newsletter tab shows: the counts, the last 10 newsletter sends, newest first, and why the newsletter that is
 * sending waits, when it does. This is the newsletter's own history for everyone who may send it; Group email's history
 * (GET /api/admin/campaigns) shows the Media manager seat only the list sends and its own letters. Three queries.
 *
 * `waits` is the error words of the next untried row of the newsletter that is sending, the row a run would send next:
 * a list campaign that cannot go from a deployment, for its link key, its sender or a gate it cannot read, or that
 * waits for Amazon SES, writes its reason there (functions/utils/admin/campaigns.ts), and no other answer carries it.
 * Null when no newsletter is sending or that row holds no words.
 */
export async function listSummary(db: D1Database, listId: string): Promise<NewsletterCounts & { recent: NewsletterSend[]; waits: string | null }> {
  const counts = await listCounts(db, listId)
  const { results } = await db
    .prepare(
      `SELECT id, subject, total_recipients, sent_count, failed_count, skipped_count, status, created_at, completed_at
         FROM email_campaigns WHERE list_id = ?1
        ORDER BY created_at DESC, rowid DESC LIMIT 10`,
    )
    .bind(listId)
    .all<{
      id: string; subject: string; total_recipients: number; sent_count: number; failed_count: number; skipped_count: number
      status: NewsletterSend['status']; created_at: string; completed_at: string | null
    }>()
  // The sending newsletter as sendingListCampaign reads it, and its next untried row as the campaign sender picks it.
  const next = await db
    .prepare(
      `SELECT r.error AS error
         FROM email_campaign_recipients r
        WHERE r.campaign_id = (SELECT id FROM email_campaigns WHERE list_id = ?1 AND status = 'sending' ORDER BY created_at, rowid LIMIT 1)
          AND r.status = 'pending' AND r.sending_at IS NULL
        ORDER BY r.rowid LIMIT 1`,
    )
    .bind(listId)
    .first<{ error: string | null }>()
  return {
    ...counts,
    waits: next?.error ?? null,
    recent: (results ?? []).map((row) => ({
      id: row.id,
      subject: row.subject,
      totalRecipients: row.total_recipients,
      sentCount: row.sent_count,
      failedCount: row.failed_count,
      skippedCount: row.skipped_count,
      status: row.status,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    })),
  }
}

/** listSummary for the newsletter. */
export function newsletterSummary(db: D1Database): Promise<NewsletterCounts & { recent: NewsletterSend[]; waits: string | null }> {
  return listSummary(db, NEWSLETTER_LIST_ID)
}

/**
 * Makes one send on a list, in one db.batch, which D1 runs as one transaction and counts as one query:
 * - the campaign row, inserted only while no other send on the list is sending, so two presses at the same moment make
 *   one: id `campaign-${Date.now().toString(36)}` as Group email's, status 'sending', the list's id, and in filter_json
 *   the list and the 16 characters of the link key it was made with (linkKeyCheck in ./links);
 * - a contact for every address of the audience that has none yet, which puts the address on no list;
 * - a recipient row for each contact whose address is in the audience, has no 'out' on the list, has not stopped all
 *   optional mail and is not on the do-not-send list, in the order of the addresses. The recipients are the audience
 *   alone: a choice never adds an address to the newsletter (the rule of decision 28), and a spam report's mark does not
 *   keep anyone off it, since both of LCA's lists are main mailers and a report made on the newsletter wrote an 'out';
 * - the campaign's total, counted from its rows.
 * Each statement after the first writes only when the first made the campaign. Answers null when it did not.
 */
export async function createListCampaign(
  db: D1Database,
  args: { listId: string; subject: string; bodyHtml: string; createdBy: string; linkCheck: string; notWhileScheduled?: boolean },
): Promise<{ campaignId: string; totalRecipients: number } | null> {
  const campaignId = `campaign-${Date.now().toString(36)}`
  // With notWhileScheduled (Group email's tab while MAIL_LATER_ON is set, rule 7), the insert also requires that no
  // letter of the list holds a time, in the same statement, so the tab and a scheduled letter never both go. Without
  // it the statement is today's and names no letter.
  const scheduled = args.notWhileScheduled
    ? `
            AND NOT EXISTS (SELECT 1 FROM newsletter_issues i WHERE i.list_id = ?2 AND ${holdsTimeSql('i.send_at')} AND i.campaign_id IS NULL AND i.set_aside_at IS NULL)`
    : ''
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status, list_id)
         SELECT ?1, ?3, ?4, ?5, 0, ?6, 'sending', ?2
          WHERE NOT EXISTS (SELECT 1 FROM email_campaigns WHERE list_id = ?2 AND status = 'sending')${scheduled}`,
      )
      .bind(campaignId, args.listId, args.subject, args.bodyHtml, JSON.stringify({ list: args.listId, linkCheck: args.linkCheck }), args.createdBy),
    ...audienceStatements(db, campaignId, args.listId),
  ])
  if (!results[0]?.meta.changes) return null
  return { campaignId, totalRecipients: results[2]?.meta.changes ?? 0 }
}

/**
 * The three statements of a send after its campaign row, shared by the tab's send (createListCampaign) and the page's
 * (createLetterCampaign): a contact for every address of the audience that has none yet, a recipient row for each
 * contact the send may reach, and the campaign's total, counted from its rows. Each writes only when the campaign row
 * `campaignId` exists on the list, so a batch whose first statements made nothing writes nothing here.
 */
function audienceStatements(
  db: D1Database,
  campaignId: string,
  listId: string,
  choice: SendChoice = LIST_ALONE,
): [D1PreparedStatement, D1PreparedStatement, D1PreparedStatement] {
  const made = 'EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1 AND list_id = ?2)'
  const typed = extrasBind(choice)
  return [
    // A typed address that is no member gets its contact here, as a test's address does, so its links work.
    db
      .prepare(
        `INSERT OR IGNORE INTO mail_contacts (id, address)
         SELECT lower(hex(randomblob(16))), a.address FROM (${audienceOf(listId, choice, '?3')}) a WHERE ${made}`,
      )
      .bind(campaignId, listId, ...typed),
    // OR IGNORE: a second press in the same millisecond carries the same campaign id and finds the rows already there.
    db
      .prepare(
        `INSERT OR IGNORE INTO email_campaign_recipients (id, campaign_id, member_id, email, contact_id)
         SELECT 'rcpt-' || ?1 || '-' || c.id, ?1, NULL, c.address, c.id
           FROM mail_contacts c
          WHERE ${made}
            AND c.address IN (${audienceOf(listId, choice, '?4')})
            AND NOT EXISTS (SELECT 1 FROM mail_list_choices ch WHERE ch.contact_id = c.id AND ch.list_id = ?2 AND ch.choice = ?3)
            AND c.optional_off_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM mail_do_not_send d WHERE d.address = c.address)
          ORDER BY c.address`,
      )
      .bind(campaignId, listId, OUT, ...typed),
    db
      .prepare(`UPDATE email_campaigns SET total_recipients = (SELECT COUNT(*) FROM email_campaign_recipients WHERE campaign_id = ?1) WHERE id = ?1 AND list_id = ?2`)
      .bind(campaignId, listId),
  ]
}

/**
 * How many of a widened send's rows came by each way: the list, a past member ('expired' or, since decision 86,
 * 'none'; the key `ended` kept so that rows already kept read the same), typed in.
 */
export interface SendReach {
  list: number
  ended: number
  typedIn: number
}

/**
 * The statement a widened send runs after its total: its numbers by each way, counted from its own rows, kept in
 * filter_json as `reach`. A row counts for the list when an active membership holds its address, for a past
 * member when asked and one holds it (ENDED_MEMBER), and as typed in otherwise. No address is kept.
 */
function reachStatement(db: D1Database, campaignId: string, listId: string, choice: SendChoice): D1PreparedStatement {
  const rows = 'SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = ?1'
  const onList = inListAudienceSql(listId, 'r.email')
  const ended = `(?3 = 1 AND EXISTS (SELECT 1 FROM members m WHERE ${MEMBER_ADDRESS} = r.email AND ${ENDED_MEMBER}))`
  return db
    .prepare(
      `UPDATE email_campaigns
          SET filter_json = json_set(filter_json, '$.reach', json_object(
                'list', (${rows} AND ${onList}),
                'ended', (${rows} AND NOT ${onList} AND ${ended}),
                'typedIn', (${rows} AND NOT ${onList} AND NOT ${ended})))
        WHERE id = ?1 AND list_id = ?2`,
    )
    .bind(campaignId, listId, choice.alsoEnded ? 1 : 0)
}

/** What the page's send made, or why it made nothing. */
export type LetterCampaignResult =
  | { made: { campaignId: string; totalRecipients: number; reach?: SendReach } }
  | { refused: Refusal }
  | { sending: true }
  | { notDue: true }
  | { notFound: true }

/**
 * What only the scheduled-jobs worker passes to createLetterCampaign (ws16-sending-next.md, rules 2, 4 and 24): the
 * letter's time as it read it, which the mark then requires to be set, to be that time and to have come; and the
 * activity row of the send, in the name of the person who scheduled it, written in the same batch only when the mark
 * took. Its detail gains the campaign's id and count, the list and the time.
 */
export interface DueMark {
  sendAt: string
  /** The scheduler's account: its id and its address, which the activity log always holds. */
  actor: { id: string; email: string }
  detail: Record<string, unknown>
}

/**
 * Makes the send of a list's stored letter, from the newsletter's own page, in one db.batch, which D1 runs as one
 * transaction:
 * - first the mark: the letter's campaign_id is set to this send's id and its version moved by one, only while it is
 *   the list's open letter at the version given, not a template, no send on the list is sending and no campaign has
 *   this id. This is the only gate, so two presses, two tabs, a save or a start at the same moment leave one mark;
 * - the campaign row, copied from the letter that carries this mark, so what goes out is exactly the letter at that
 *   version: its subject and words, and in filter_json the list, the link key's check, its look, month and preview
 *   line; status 'sending';
 * - the three statements of the audience, as the tab's send makes them;
 * - with `due` (the worker's alone), the activity row of the send, written only when the campaign exists;
 * - then three reads, which say why the mark was not made: the letter as it now stands, a send on the list that is
 *   sending, and, with `due`, whether the letter's time is set and has come.
 * The id is `campaign-`, the time in base 36, `-` and 8 random hex characters, so two sends in one millisecond carry
 * different ids. updated_by and updated_at are left as they are.
 *
 * Sending later (ws16-sending-next.md, Part 1). The mark empties the letter's time and everything kept with it, send_at,
 * scheduled_by, scheduled_at, link_check, held_reason and send_choice, in the same statement (rule 3), so a person's Send
 * and the worker never both send: the second mark finds no open letter, and typed addresses do not stay on a sent row.
 * With `due` the mark also requires the time read to be the letter's, and to have come (rule 2); when only that failed
 * the answer is notDue, never sending. A send made by the schedule carries its time in filter_json as `sendAt`, so the
 * next suggested date reads the time asked for and not the time it went (rule 24). Who it goes to is the caller's: the
 * letter's stored choice, read on the server (rule 21).
 *
 * A club tournament announcement (WS16 part 3, change B, decision 96), on LCA tournament email alone: the mark's WHERE
 * also requires the letter's stored facts (event_json), its club when the facts name one, and fewer than
 * MAX_ANNOUNCEMENTS letters for the same event already marked (each counts once marked, whether or not every address
 * took it); and the campaign's filter_json, in the same INSERT ... SELECT, takes the look 'tournament' in place of
 * 'navy', the club's name read from clubs there, and the stored facts as `event`, so nothing is read live during the
 * send. Since change C, lookOf reads that look and the sweep sends the campaign in it (renderTournament), from LCA
 * Tournaments, only while MAIL_TOURNAMENTS_ON is set (listFault). The newsletter's two statements are as they were,
 * byte for byte.
 *
 * `logo` (migration 0086): the newsletter's "Add the official LCA logo" as the caller read it from the letter at the
 * version it marks (on unless a person turned it off), so the look holds 'logo' true exactly when that version shows
 * it; any save between the read and the mark moves the version, and then no mark is made. Left out or false, the
 * statements are as they were before the logo, and the email has none.
 */
export async function createLetterCampaign(
  db: D1Database,
  args: { listId: string; issueId: string; version: number; createdBy: string; linkCheck: string; choice?: SendChoice; due?: DueMark; logo?: boolean },
): Promise<LetterCampaignResult> {
  const choice = args.choice ?? LIST_ALONE
  const wide = widened(choice)
  const due = args.due ?? null
  const random = crypto.getRandomValues(new Uint8Array(4))
  const campaignId = `campaign-${Date.now().toString(36)}-${Array.from(random, (b) => b.toString(16).padStart(2, '0')).join('')}`
  const scheduledLook = due ? `, 'sendAt', ?6` : ''
  const announcement = args.listId === TOURNAMENTS_LIST_ID
  // The announcement's own conditions (change B): its facts, its club when they name one, and the two-letter limit.
  const announcementWhere = announcement
    ? `
            AND event_json IS NOT NULL AND event_kind IS NOT NULL AND event_id IS NOT NULL
            AND (json_extract(event_json, '$.clubId') IS NULL OR club_id = json_extract(event_json, '$.clubId'))
            AND (SELECT COUNT(*) FROM newsletter_issues s
                  WHERE s.list_id = ?2 AND s.event_kind = newsletter_issues.event_kind AND s.event_id = newsletter_issues.event_id
                    AND s.campaign_id IS NOT NULL) < ${MAX_ANNOUNCEMENTS}`
    : ''
  const look = announcement
    ? `'look', 'tournament', 'month', i.month_label, 'preheader', i.preheader, 'club', (SELECT k.name FROM clubs k WHERE k.id = i.club_id), 'event', json(i.event_json)`
    : `'look', 'navy', 'month', i.month_label, 'preheader', i.preheader${args.logo === true ? `, 'logo', json('true')` : ''}`
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE newsletter_issues
            SET campaign_id = ?1, version = version + 1,
                send_at = NULL, scheduled_by = NULL, scheduled_at = NULL, link_check = NULL, held_reason = NULL, send_choice = NULL
          WHERE id = ?3 AND list_id = ?2 AND version = ?4 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL
            AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE list_id = ?2 AND status = 'sending')
            AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1)
            AND (?5 IS NULL OR (send_at IS NOT NULL AND send_at = ?5 AND send_at <= datetime('now')))${announcementWhere}`,
      )
      .bind(campaignId, args.listId, args.issueId, args.version, due?.sendAt ?? null),
    db
      .prepare(
        `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status, list_id)
         SELECT ?1, i.subject, i.body_html, json_object('list', ?2, 'linkCheck', ?3, ${look}${scheduledLook}), 0, ?4, 'sending', ?2
           FROM newsletter_issues i
          WHERE i.id = ?5 AND i.list_id = ?2 AND i.campaign_id = ?1`,
      )
      .bind(campaignId, args.listId, args.linkCheck, args.createdBy, args.issueId, ...(due ? [due.sendAt] : [])),
    ...audienceStatements(db, campaignId, args.listId, choice),
  ]
  if (wide) statements.push(reachStatement(db, campaignId, args.listId, choice))
  if (due) statements.push(dueLogStatement(db, campaignId, args.listId, due, wide))
  // Change F: the request the letter was started from is closed as sent, after every statement above so no index moves.
  if (announcement) statements.push(requestSentStatement(db, campaignId, args.issueId, args.createdBy))
  const read = statements.length
  statements.push(
    letterStateStatement(db, args.issueId, args.listId),
    db.prepare(`SELECT id FROM email_campaigns WHERE list_id = ?1 AND status = 'sending' AND id <> ?2 LIMIT 1`).bind(args.listId, campaignId),
    db.prepare(`SELECT (send_at IS NOT NULL AND send_at <= datetime('now')) AS due FROM newsletter_issues WHERE id = ?1 AND list_id = ?2`).bind(args.issueId, args.listId),
  )
  const results = await db.batch(statements)
  if (results[0]?.meta.changes === 1) {
    const totalRecipients = results[3]?.meta.changes ?? 0
    if (!wide) return { made: { campaignId, totalRecipients } }
    const kept = await db.prepare(`SELECT json_extract(filter_json, '$.reach') AS reach FROM email_campaigns WHERE id = ?1`).bind(campaignId).first<{ reach: string | null }>()
    const reach = kept?.reach ? (JSON.parse(kept.reach) as SendReach) : { list: 0, ended: 0, typedIn: 0 }
    return { made: { campaignId, totalRecipients, reach } }
  }
  const row = (results[read]?.results as StateRow[] | undefined)?.[0]
  if (!row) return { notFound: true }
  if (row.campaign_id !== null || row.set_aside_at !== null || row.version !== args.version) return { refused: refusalOf(row) }
  const another = (results[read + 1]?.results as unknown[] | undefined)?.length ?? 0
  const dueNow = (results[read + 2]?.results as Array<{ due: number }> | undefined)?.[0]?.due === 1
  if (due && another === 0 && (!dueNow || row.send_at !== due.sendAt)) return { notDue: true }
  return { sending: true }
}

/**
 * The activity row of a send made by the schedule (rule 4): today's group_email_sent, in the name of the person who
 * scheduled it, with the campaign's id and count, the list and the time beside the caller's detail, and, for a widened
 * send, its reach as a hand Send records it; written only when the campaign `campaignId` exists, so in the mark's own
 * batch the row exists exactly when the mark took. The reach statement runs before it in the same batch.
 */
function dueLogStatement(db: D1Database, campaignId: string, listId: string, due: DueMark, wide: boolean): D1PreparedStatement {
  const reach = wide ? `, '$.reach', json(json_extract(c.filter_json, '$.reach'))` : ''
  return db
    .prepare(
      `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
       SELECT ?1, ?2, ?3, 'group_email_sent', NULL, c.subject,
              json_set(?4, '$.campaign_id', c.id, '$.recipients', c.total_recipients, '$.list', c.list_id, '$.sendAt', ?6${reach})
         FROM email_campaigns c
        WHERE c.id = ?5 AND c.list_id = ?7`,
    )
    .bind(auditId(), due.actor.id, due.actor.email, JSON.stringify(due.detail), campaignId, due.sendAt, listId)
}

/**
 * The mark's statement for a representative's request (WS16 part 3, change F): the request the letter carries becomes
 * sent, with this campaign, the minute it was marked (in send_at's form) and who sent it, only while it is being written and only when the letter now
 * carries this campaign, so a mark that did not take closes nothing. Its count is written when the send closes
 * (requestCloseStatement in ./announceClose). The one-open index then no longer holds the event.
 */
function requestSentStatement(db: D1Database, campaignId: string, issueId: string, by: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE announce_requests SET status = 'sent', campaign_id = ?1, sent_at = strftime('%Y-%m-%d %H:%M:00'), closed_by = ?3, version = version + 1,
       updated_at = datetime('now') WHERE status = 'being_written' AND id = (SELECT request_id FROM newsletter_issues WHERE id = ?2 AND campaign_id = ?1)`,
    )
    .bind(campaignId, issueId, by)
}

/** The send on a list that is sending now, if any: its id and its subject. One query. */
export async function sendingListCampaign(db: D1Database, listId: string): Promise<{ id: string; subject: string } | null> {
  return db
    .prepare(`SELECT id, subject FROM email_campaigns WHERE list_id = ?1 AND status = 'sending' ORDER BY created_at, rowid LIMIT 1`)
    .bind(listId)
    .first<{ id: string; subject: string }>()
}

/**
 * Stops the send on a list that is sending, in one db.batch: its untried rows (pending, and not marked sending) are
 * failed with STOPPED_WORDS and counted in failed_count, and the send is closed as the campaign sender closes one,
 * 'completed', or 'failed' when nothing went, so the sweep and the next send pass over it. A row already marked sending
 * is left to its run, which sends it; a run that holds rows it has not marked finds them failed and sends none of
 * them. Answers the number of rows stopped, or null when nothing on the list was sending. Since change F the same batch
 * closes the request of a send it closed (requestCloseStatement in ./announceClose), once no row of it is in flight, and with `env` the
 * representative's one email follows the batch.
 */
export async function stopListCampaign(db: D1Database, listId: string, env?: CampaignEnv): Promise<number | null> {
  const results = await db.batch([
    db
      .prepare(
        `UPDATE email_campaigns
            SET failed_count = failed_count + (SELECT COUNT(*) FROM email_campaign_recipients r
                                                WHERE r.campaign_id = email_campaigns.id AND r.status = 'pending' AND r.sending_at IS NULL)
          WHERE list_id = ?1 AND status = 'sending'`,
      )
      .bind(listId),
    db
      .prepare(
        `UPDATE email_campaign_recipients SET status = 'failed', error = ?2
          WHERE status = 'pending' AND sending_at IS NULL
            AND campaign_id IN (SELECT id FROM email_campaigns WHERE list_id = ?1 AND status = 'sending')`,
      )
      .bind(listId, STOPPED_WORDS),
    db
      .prepare(
        `UPDATE email_campaigns
            SET status = CASE WHEN sent_count = 0 AND failed_count > 0 THEN 'failed' ELSE 'completed' END,
                completed_at = datetime('now')
          WHERE list_id = ?1 AND status = 'sending'`,
      )
      .bind(listId),
    // Change F: in the same batch, on LCA tournament email, the request of a send this stop closed takes its count, once no
    // row is left in flight; while rows are in flight their run, or the sweep's write-off, closes it with the real count.
    ...(listId === TOURNAMENTS_LIST_ID ? [requestCloseStatement(db, null)] : []),
  ])
  // Change F: the email goes after the batch, before any answer, since the close may have counted another send's request
  // even when nothing on the list was sending; it never throws, so it can neither undo nor fail the stop.
  if (env) await tellRequesters(env, results[3])
  if (!results[2]?.meta.changes) return null
  return results[1]?.meta.changes ?? 0
}

/**
 * The three statements the member delete (functions/api/admin/members/[id].ts) runs in one batch once the member's row
 * is gone, so a person whose account an LCA admin deletes is not sent the newsletter that is sending: that send's rows
 * for the deleted account's address that are pending and not marked sending, when no account in the newsletter's
 * audience holds the address any more, by the audience clause above, are counted into skipped_count and taken out, and
 * the send's total is counted again from its rows, as a list campaign's total always is. A family's address stays
 * while another account on it holds an active membership, and a row a run has marked is left to that run. With no
 * newsletter sending, or no row for the address, they change nothing. Each statement uses the audience clause at most
 * once.
 */
export function leaveSendingNewsletter(db: D1Database, email: string | null): D1PreparedStatement[] {
  return leaveSendingList(db, email, NEWSLETTER_LIST_ID)
}

/**
 * leaveSendingNewsletter's three statements for any of LCA's lists (WS16 part 3, change A): the send on `listId` that is
 * sending loses the address's untried rows when no account in that list's audience holds it any more. A send on
 * another list is left as it is.
 */
export function leaveSendingList(db: D1Database, email: string | null, listId: string): D1PreparedStatement[] {
  const sending = (list: string) => `list_id = ${list} AND status = 'sending'`
  const leaving = (row: string) =>
    `${row}status = 'pending' AND ${row}sending_at IS NULL AND ${row}email = lower(trim(?1, ${SPACES})) AND NOT ${inListAudienceSql(listId, `${row}email`)}`
  return [
    db
      .prepare(
        `UPDATE email_campaigns
            SET skipped_count = skipped_count + (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id AND ${leaving('r.')})
          WHERE ${sending('?2')}`,
      )
      .bind(email, listId),
    db
      .prepare(
        `DELETE FROM email_campaign_recipients
          WHERE ${leaving('email_campaign_recipients.')} AND campaign_id IN (SELECT id FROM email_campaigns WHERE ${sending('?2')})`,
      )
      .bind(email, listId),
    db
      .prepare(`UPDATE email_campaigns SET total_recipients = (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = email_campaigns.id) WHERE ${sending('?1')}`)
      .bind(listId),
  ]
}

/**
 * The statement the member delete runs in the same batch, after leaveSendingNewsletter's three (checkpoint M's review):
 * the contact of the deleted account's address is removed when no member's account holds the address any more and the
 * contact holds nothing, no choice on any list, no stop-all and no spam report's mark, since a contact that holds
 * nothing serves no purpose once nobody holds the address. A contact that holds any of them stays: a choice and a
 * stop-all are the person's own word, and a report's mark must outlive the account. With no contact for the address,
 * which is always while MAIL_LISTS_ON is unset and no list email or test was ever sent, it changes nothing.
 */
export function forgetEmptyContact(db: D1Database, email: string | null): D1PreparedStatement {
  return db
    .prepare(
      `DELETE FROM mail_contacts
        WHERE address = lower(trim(?1, ${SPACES}))
          AND optional_off_at IS NULL AND complained_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM mail_list_choices c WHERE c.contact_id = mail_contacts.id)
          AND NOT EXISTS (SELECT 1 FROM members m WHERE ${MEMBER_ADDRESS} = mail_contacts.address)`,
    )
    .bind(email)
}

/**
 * A person's email choices go with them to a new address (moveMemberEmail in ../admin/members): the stop all, a spam
 * report's mark and each list choice the old address holds are written for the new one. Where the new address already
 * has its own, a stop all or a mark it holds stays, and an 'out' wins over anything else. The old address keeps what it
 * had, since another account may still hold it and mail already sent carries its links. The do-not-send list is about
 * dead mailboxes, so it never moves. Both addresses are as normalizeAddress writes them.
 */
export function carryChoices(db: D1Database, from: string, to: string): D1PreparedStatement[] {
  return [
    db.prepare(
      `INSERT OR IGNORE INTO mail_contacts (id, address)
       SELECT lower(hex(randomblob(16))), ?2 FROM mail_contacts c
        WHERE c.address = ?1 AND (c.optional_off_at IS NOT NULL OR c.complained_at IS NOT NULL
              OR EXISTS (SELECT 1 FROM mail_list_choices ch WHERE ch.contact_id = c.id))`,
    ).bind(from, to),
    db.prepare(
      `UPDATE mail_contacts
          SET optional_off_at = COALESCE(optional_off_at, (SELECT o.optional_off_at FROM mail_contacts o WHERE o.address = ?1)),
              complained_at = COALESCE(complained_at, (SELECT o.complained_at FROM mail_contacts o WHERE o.address = ?1))
        WHERE address = ?2`,
    ).bind(from, to),
    db.prepare(
      `INSERT INTO mail_list_choices (contact_id, list_id, choice, source, updated_at)
       SELECT n.id, ch.list_id, ch.choice, ch.source, ch.updated_at
         FROM mail_contacts o
         JOIN mail_list_choices ch ON ch.contact_id = o.id
         JOIN mail_contacts n ON n.address = ?2
        WHERE o.address = ?1
       ON CONFLICT (contact_id, list_id) DO UPDATE SET choice = excluded.choice, source = excluded.source, updated_at = excluded.updated_at
        WHERE excluded.choice = ?3 AND mail_list_choices.choice <> ?3`,
    ).bind(from, to, OUT),
  ]
}

/**
 * The statement that makes the contact for one address when it has none, which puts the address on no list: its id 32
 * random hex characters. contactFor runs it on its own, and the receiver of Amazon's reports in the batch of a spam
 * report (./sesEvents, WS16 step 8), so every contact is made the one way.
 */
export function makeContact(db: D1Database, address: string): D1PreparedStatement {
  return db.prepare('INSERT OR IGNORE INTO mail_contacts (id, address) VALUES (lower(hex(randomblob(16))), ?1)').bind(address)
}

/**
 * The contact for one address, made when it has none, which puts the address on no list: a test send carries the real
 * links for the address it goes to. Two queries.
 */
export async function contactFor(db: D1Database, address: string): Promise<string> {
  await makeContact(db, address).run()
  const row = await db.prepare('SELECT id FROM mail_contacts WHERE address = ?1').bind(address).first<{ id: string }>()
  if (!row) throw new Error('The contact could not be made.')
  return row.id
}
