// functions/api/admin/clubs/[id]/officers.ts
// The officers shown on a club's public page. A rep manages their own club's
// list; an admin manages any. Officers must belong to the club: their name
// is published on the club page, so a rep can list only people who are
// actually on their roster. A person admitted by a regional seat alone gets
// the officers without their emails, and adds or removes none: 403 in
// words (functions/utils/clubs/memberView.ts).
//
// With CLUB_PAGES_ON set (functions/utils/clubs/pages.ts) a player is no
// longer tied to a club, but the people who run it stay (decision 19): the
// list is kept by the club's keepers, the people canManageClub admits (an
// LCA admin, the club's rep and the region's representative), each chosen
// from LCA's members by name, with their role in words. Then:
//   - GET answers the list without anyone's email, to everyone
//     requireClubView admits;
//   - GET with ?find= answers up to ten members whose full name holds the
//     text, each by id and full name, with their email too only when
//     another member who may be chosen shares that full name exactly, to a
//     keeper only, counted
//     against the keeper's hourly limit (functions/utils/rateLimit.ts);
//   - POST adds a member who need not be on the club's roster, the region's
//     representative included, and refuses the same person twice.
// With it unset every answer is what it was, and `find` is not read.
import type { Env } from '../../../../types'
import { isResponse, requireClubRep, requireClubView, type AuthedMember } from '../../../../utils/auth'
import {
  errorResponse,
  handleOptions,
  jsonResponse,
  parseJsonBody,
} from '../../../../utils/response'
import { recordAdminAction } from '../../../../utils/admin/audit'
import { admittedByRegionAlone, listClubPeople, officersWithoutEmail, ROSTER_KEPT_BACK } from '../../../../utils/clubs/memberView'
import { CLUB_PAGES_ON } from '../../../../utils/clubs/pages'
import { limit } from '../../../../utils/rateLimit'
import { PAST_MEMBER_NAME } from '../../../../../domain/members/pastMember'
import { SAME_EMAIL_HINT, hintKey, sameNameHints } from '../../../../../domain/mail/sameNameHints'

/** The most members one find answers. */
export const FIND_LIMIT = 10

/** The fewest letters a find takes, once its spaces are taken off. */
export const FIND_MIN = 2

/** The most characters a find takes, once its spaces are taken off. */
export const FIND_MAX = 100

/** How many finds one keeper may make in an hour, counted by their member id: the panel asks once a pause in typing. */
export const FINDS_AN_HOUR_FROM_ONE_MEMBER = 300

/** The rate limit's route for the finds (functions/utils/rateLimit.ts). */
export const FIND_LIMIT_ROUTE = 'admin/clubs/officers:find'

/** The words of each refusal made only while CLUB_PAGES_ON is set. */
export const PEOPLE_WORDS = {
  findTooShort: 'Type at least two letters of the person\'s name.',
  findTooLong: 'Type no more than 100 characters of the person\'s name.',
  findBusy: 'You have searched too many times this hour. Try again in an hour.',
  findCannot: 'The search cannot be made right now. Try again later.',
  noClub: 'Club not found',
  required: 'Choose a person and write their role.',
  roleTooLong: 'The role must be 60 characters or fewer.',
  notFound: 'That person was not found. Search for them by name and choose them again.',
  twice: 'That person already runs this club. Remove them first to change their role.',
} as const

interface AddOfficerBody {
  memberId?: string
  title?: string
}

async function listOfficers(db: D1Database, clubId: string) {
  const { results } = await db
    .prepare(
      `SELECT co.id, co.member_id, co.role, m.full_name, m.email
       FROM club_officers co
       JOIN members m ON co.member_id = m.id
       WHERE co.club_id = ?
       ORDER BY co.created_at`,
    )
    .bind(clubId)
    .all()
  return results ?? []
}

/**
 * Members whose full name holds the text, in any case, by full name: their
 * id and full name, and their email only beside a twin of the same name. Walk-in rows (role 'guest') and a guardian's child
 * profiles (guardian_id set) are not members to choose. instr() reads the
 * text as it is, so no character in it is a pattern. SQLite's lower() and
 * NOCASE fold A to Z alone: an accented capital does not match its small
 * letter, so "É" finds only "É".
 */
export async function findMembers(db: D1Database, text: string, keeperId: string): Promise<Array<{ id: string; full_name: string; email?: string }>> {
  // A member's email comes with them only when another member who may be chosen (neither a walk-in row nor a child
  // profile) has exactly the same full name, counted over every such member and not only the ten answered, so a
  // keeper can tell the two apart; the answer of Tuesday, December 1, 2026. Anyone whose name is their own
  // is answered by id and full name alone. The keeper's own account is never counted as a twin, so a keeper cannot
  // take another member's name to read that member's email. An account made ahead by Admin's "Add past members"
  // (decision 103) is left out until its person saves a name: every one shares the placeholder name, so each would
  // be the others' twin and carry its email.
  const { results } = await db
    .prepare(
      `SELECT m.id, m.full_name,
              CASE WHEN (SELECT COUNT(*) FROM members t
                          WHERE t.full_name = m.full_name AND t.role != 'guest' AND t.guardian_id IS NULL AND t.id != ?) > 1
                   THEN m.email END AS email
         FROM members m
        WHERE m.role != 'guest' AND m.guardian_id IS NULL AND m.full_name != ? AND instr(lower(m.full_name), lower(?)) > 0
        ORDER BY m.full_name COLLATE NOCASE, m.id
        LIMIT ?`,
    )
    .bind(keeperId, PAST_MEMBER_NAME, text, FIND_LIMIT)
    .all<{ id: string; full_name: string; email: string | null }>()
  return (results ?? []).map((row) => (row.email ? { id: row.id, full_name: row.full_name, email: row.email } : { id: row.id, full_name: row.full_name }))
}

/**
 * For a keeper who is not an LCA admin, a twin's address is cut to the start that tells the twins apart
 * (domain/mail/sameNameHints.ts), never the whole of it. It rides in the same `email` key the page shows.
 */
export async function asHints(db: D1Database, found: Array<{ id: string; full_name: string; email?: string }>, keeperId: string) {
  const names = [...new Set(found.filter((m) => m.email).map((m) => m.full_name))]
  if (names.length === 0) return found
  const { results } = await db
    .prepare(
      `SELECT id, full_name, email FROM members
        WHERE role != 'guest' AND guardian_id IS NULL AND id != ? AND full_name IN (SELECT value FROM json_each(?))
        ORDER BY id`,
    )
    .bind(keeperId, JSON.stringify(names))
    .all<{ id: string; full_name: string; email: string }>()
  const hints = new Map<string, string>()
  for (const name of names) {
    const twins = (results ?? []).filter((m) => m.full_name === name)
    // One hint for each address, so two twins who share one do not read as two addresses.
    const addresses = [...new Set(twins.map((m) => hintKey(m.email)))]
    const worded = sameNameHints(addresses)
    for (const twin of twins) {
      const shared = twins.filter((m) => hintKey(m.email) === hintKey(twin.email)).length > 1
      const hint = shared ? SAME_EMAIL_HINT : worded[addresses.indexOf(hintKey(twin.email))]
      if (hint) hints.set(twin.id, hint)
    }
  }
  return found.map((m) => {
    if (!m.email) return m
    const hint = hints.get(m.id)
    return hint ? { id: m.id, full_name: m.full_name, email: hint } : { id: m.id, full_name: m.full_name }
  })
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  if (CLUB_PAGES_ON) {
    const find = new URL(context.request.url).searchParams.get('find')
    if (find !== null) {
      // Only a keeper looks members up: an observer, who may read the list, is refused here.
      const keeper = await requireClubRep(context.request, context.env, clubId)
      if (isResponse(keeper)) return keeper
      const text = find.trim()
      if (text.length < FIND_MIN) return errorResponse(PEOPLE_WORDS.findTooShort, 400)
      if (text.length > FIND_MAX) return errorResponse(PEOPLE_WORDS.findTooLong, 400)
      // Each keeper's own count, by their id.
      const counted = await limit(context.env, context.request, FIND_LIMIT_ROUTE, { perHour: FINDS_AN_HOUR_FROM_ONE_MEMBER, key: keeper.member.id })
      if (!counted.ok) return errorResponse(counted.status === 429 ? PEOPLE_WORDS.findBusy : PEOPLE_WORDS.findCannot, counted.status)
      const found = await findMembers(context.env.DB, text, keeper.member.id)
      const members = keeper.member.role === 'lca_admin' ? found : await asHints(context.env.DB, found, keeper.member.id)
      return jsonResponse({ members }, 200, { 'Cache-Control': 'no-store' })
    }
  }
  const authResult = await requireClubView(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult
  if (CLUB_PAGES_ON) return jsonResponse({ officers: await listClubPeople(context.env.DB, clubId) })

  const officers = await listOfficers(context.env.DB, clubId)
  return jsonResponse({ officers: admittedByRegionAlone(authResult.member, clubId) ? officersWithoutEmail(officers) : officers })
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const clubId = context.params.id as string
  const authResult = await requireClubRep(context.request, context.env, clubId)
  if (isResponse(authResult)) return authResult
  if (CLUB_PAGES_ON) return addPerson(context.env.DB, context.request, authResult, clubId)
  // Officers are chosen from the roster, and whether a member id is on it
  // is the roster's to tell, so a person admitted by the region alone adds
  // none. Member ids are public on the tournament pages.
  if (admittedByRegionAlone(authResult.member, clubId)) return errorResponse(ROSTER_KEPT_BACK, 403)

  const body = await parseJsonBody<AddOfficerBody>(context.request)
  const title = body?.title?.trim()
  if (!body?.memberId || !title) {
    return errorResponse('memberId and title are required', 400)
  }
  if (title.length > 60) {
    return errorResponse('Title must be 60 characters or fewer', 400)
  }

  const member = await context.env.DB.prepare(
    'SELECT id FROM members WHERE id = ? AND club_id = ?',
  )
    .bind(body.memberId, clubId)
    .first()
  if (!member) {
    return errorResponse('That member is not on this club\'s roster', 400)
  }

  const id = `officer-${crypto.randomUUID()}`
  await context.env.DB.prepare(
    `INSERT INTO club_officers (id, club_id, member_id, role) VALUES (?, ?, ?, ?)`,
  )
    .bind(id, clubId, body.memberId, title)
    .run()

  const officers = await listOfficers(context.env.DB, clubId)
  const added = (officers as Array<{ id: string; full_name: string }>).find((o) => o.id === id)
  await recordAdminAction(context.env.DB, authResult.member, {
    action: 'officer_add',
    targetMemberId: body.memberId,
    targetLabel: added?.full_name ?? null,
    detail: { club_id: clubId, title },
  })

  return jsonResponse({ officers }, 201)
}

/**
 * The POST while CLUB_PAGES_ON is set: any keeper of the club, the region's
 * representative included, adds a member of LCA by their id, who need not be
 * on the club's roster, with a role of 1 to 60 characters. A walk-in row or
 * a guardian's child profile is not taken, a club that does not exist is a
 * 404, and the same member is not listed twice for one club. Answers the
 * list without any email, and records the addition as today's POST does.
 */
async function addPerson(db: D1Database, request: Request, authed: AuthedMember, clubId: string): Promise<Response> {
  const body = await parseJsonBody<AddOfficerBody>(request)
  const memberId = typeof body?.memberId === 'string' ? body.memberId : ''
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!memberId || !title) return errorResponse(PEOPLE_WORDS.required, 400)
  if (title.length > 60) return errorResponse(PEOPLE_WORDS.roleTooLong, 400)

  // An LCA admin is admitted to any club id, so a club that does not exist is said in words, not met as a 500.
  if (!(await db.prepare('SELECT 1 FROM clubs WHERE id = ?').bind(clubId).first())) return errorResponse(PEOPLE_WORDS.noClub, 404)
  const member = await db.prepare('SELECT id, full_name FROM members WHERE id = ? AND role != \'guest\' AND guardian_id IS NULL')
    .bind(memberId)
    .first<{ id: string; full_name: string }>()
  if (!member) return errorResponse(PEOPLE_WORDS.notFound, 400)

  // One statement that adds the person only when they are not yet listed, so two requests at once cannot both add them.
  const added = await db.prepare(
    `INSERT INTO club_officers (id, club_id, member_id, role)
     SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM club_officers WHERE club_id = ? AND member_id = ?)`,
  )
    .bind(`officer-${crypto.randomUUID()}`, clubId, memberId, title, clubId, memberId)
    .run()
  if (!added.meta.changes) return errorResponse(PEOPLE_WORDS.twice, 400)
  await recordAdminAction(db, authed.member, {
    action: 'officer_add',
    targetMemberId: memberId,
    targetLabel: member.full_name,
    detail: { club_id: clubId, title },
  })
  return jsonResponse({ officers: await listClubPeople(db, clubId) }, 201)
}
