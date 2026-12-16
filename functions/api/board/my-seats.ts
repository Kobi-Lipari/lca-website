// functions/api/board/my-seats.ts
//
// GET: the seats the signed-in member holds now, and the clubs those seats
// give them.
//
// POST and DELETE (decision 19, while BOARD_PHOTOS_SELF_ON is set): the
// member's own picture for the Board page. POST takes the JPEG the browser
// has already cut square, as an LCA admin's upload does, and only a member
// with a current term on an active seat the Board page lists may send one;
// anyone else gets a 403 in words. Beyond the admin upload's checks it
// refuses a stated length over the limit before reading the body, and a body
// whose first bytes are not a JPEG's. DELETE takes down the caller's own
// picture, seat or no seat, so a former holder can remove theirs; with no
// picture it answers the same and touches nothing. The picture is the
// member's, as the admin's ?member= upload makes it, so a member with two
// such seats has one picture, shown on each. The checks, the key in the
// CLUB_LOGOS bucket and the column it is recorded in are the admin upload's
// own (../../utils/admin/officerPhoto.ts), so an LCA admin can still replace
// or remove it there. Each change is written to the audit log with the
// member as actor and target. While the constant is unset both answer 404
// and nothing is read or written.
//
// PUT, on the same switch and BOARD_BIOS_ON (../../utils/boardBios.ts) as
// well: writing a bio takes the same listed seat as POST (in words of its
// own), and taking one down (an empty bio or null) any signed-in member, as
// DELETE does for the photo. The
// member's own short bio for the Board page, { bio }, kept by the rule in
// domain/members/boardBio.ts that an LCA admin's (PUT on
// ../admin/officer-photo.ts) keeps too, on the member's own row, so it shows on
// each seat they hold. An empty bio or null takes it down. Each change is in
// the audit log in the member's name; the words are never recorded.
import type { Env } from '../../types'
import { isResponse, requireAuthedMember } from '../../utils/auth'
import { getRegionalClubIds } from '../../utils/admin/permissions'
import { recordAdminAction } from '../../utils/admin/audit'
import {
  holdsListedSeat,
  looksLikeJpeg,
  readOfficerPhoto,
  removeOfficerPhoto,
  saveOfficerPhoto,
  OFFICER_PHOTO_MAX_BYTES,
  OFFICER_PHOTO_PROBLEM_STATUS,
  type OfficerPhotoProblem,
} from '../../utils/admin/officerPhoto'
import { BOARD_PHOTOS_SELF_ON } from '../../utils/boardPhotos'
import { BOARD_BIOS_ON } from '../../utils/boardBios'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../utils/response'
import { boardBioRequestSchema, type BoardBioSavedResponse, type BoardPhotoRemovedResponse, type BoardPhotoSavedResponse } from '../../../domain/contracts/board'
import { cleanBoardBio } from '../../../domain/members/boardBio'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

/** The 403 for a member with no current term on a seat the Board page lists. */
export const BOARD_PHOTO_SEAT_ONLY = 'Only a member who holds a seat listed on the Board page can put up a photo there. Ask an LCA admin if you need help.'

/** The 403 for a bio from a member with no current term on a seat the Board page lists. */
export const BOARD_BIO_SEAT_ONLY = 'Only a member who holds a seat listed on the Board page can write a bio there. Ask an LCA admin if you need help.'

/** The member's words for each problem with an upload; the statuses are the admin upload's. */
const PROBLEM: Record<OfficerPhotoProblem, string> = {
  not_image: 'Choose a picture file, such as a JPEG or PNG.',
  empty: 'That file is empty. Choose a picture file.',
  too_large: 'That picture is larger than 2 MB. Choose a smaller one.',
}

/**
 * The signed-in seat holder, or the answer to return: 404 while the switch is
 * unset, 401 signed out, 403 without a listed seat, and 400 for an account id
 * the photo's key cannot carry (the admin upload refuses the same).
 */
async function seatHolder(request: Request, env: Env) {
  if (!BOARD_PHOTOS_SELF_ON) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(request, env)
  if (isResponse(authed)) return authed
  if (!(await holdsListedSeat(env.DB, authed.member.id))) return errorResponse(BOARD_PHOTO_SEAT_ONLY, 403)
  if (!/^[A-Za-z0-9_-]+$/.test(authed.member.id)) {
    return errorResponse('Your photo cannot be saved for this account. Ask an LCA admin for help.', 400)
  }
  return authed.member
}

const refuse = (problem: OfficerPhotoProblem) => errorResponse(PROBLEM[problem], OFFICER_PHOTO_PROBLEM_STATUS[problem])

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const member = await seatHolder(context.request, context.env)
  if (isResponse(member)) return member

  // A stated length over the limit is refused before a byte of the body is read.
  const stated = Number(context.request.headers.get('content-length'))
  if (Number.isFinite(stated) && stated > OFFICER_PHOTO_MAX_BYTES) return refuse('too_large')

  const upload = await readOfficerPhoto(context.request)
  if ('problem' in upload) return refuse(upload.problem)
  // The box always sends a JPEG from its square crop, so anything else is refused here.
  if (!looksLikeJpeg(upload.body)) return refuse('not_image')

  const photoUrl = await saveOfficerPhoto(context.env, 'member', member.id, upload.body)
  await recordAdminAction(context.env.DB, member, {
    action: 'board_photo_self_added',
    targetMemberId: member.id,
    targetLabel: member.full_name,
  })
  const answer: BoardPhotoSavedResponse = { photoUrl }
  return jsonResponse(answer)
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  if (!BOARD_PHOTOS_SELF_ON || !BOARD_BIOS_ON) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const member = authed.member

  const body = await parseBody(context.request, boardBioRequestSchema)
  if (isResponse(body)) return body
  const cleaned = cleanBoardBio(body.bio)
  if ('problem' in cleaned) return errorResponse(cleaned.problem, 400)
  // Writing one takes a listed seat; taking one down does not, so a former holder can clear theirs.
  if (cleaned.bio !== null && !(await holdsListedSeat(context.env.DB, member.id))) return errorResponse(BOARD_BIO_SEAT_ONLY, 403)

  await context.env.DB.prepare('UPDATE members SET board_bio = ? WHERE id = ?').bind(cleaned.bio, member.id).run()
  await recordAdminAction(context.env.DB, member, {
    action: cleaned.bio ? 'board_bio_self_set' : 'board_bio_self_removed',
    targetMemberId: member.id,
    targetLabel: member.full_name,
  })
  const answer: BoardBioSavedResponse = { bio: cleaned.bio }
  return jsonResponse(answer)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  if (!BOARD_PHOTOS_SELF_ON) return errorResponse('Not found', 404)
  const authed = await requireAuthedMember(context.request, context.env)
  if (isResponse(authed)) return authed
  const member = authed.member

  // The caller's own photo alone, read from their own row. With none there is
  // nothing to take down: the same answer, no bucket call and no audit row.
  const row = await context.env.DB.prepare('SELECT photo_url FROM members WHERE id = ?').bind(member.id).first<{ photo_url: string | null }>()
  if (row?.photo_url) {
    await removeOfficerPhoto(context.env, 'member', member.id)
    await recordAdminAction(context.env.DB, member, {
      action: 'board_photo_self_removed',
      targetMemberId: member.id,
      targetLabel: member.full_name,
    })
  }
  const answer: BoardPhotoRemovedResponse = { success: true }
  return jsonResponse(answer)
}

/**
 * The seats this member currently holds. Returns an empty array rather than
 * 403 for the overwhelming majority who hold none — this is a "what can I
 * see?" question asked on every session load, and an empty answer is a valid
 * one, not an error.
 *
 * Deliberately NOT folded into /api/me: seats are a grant that changes
 * independently of the account, and keeping them on their own endpoint means
 * a seat handoff can be reflected by refetching this alone.
 */
export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const authed = await requireAuthedMember(ctx.request, ctx.env)
  if (isResponse(authed)) return authed

  const { results } = await ctx.env.DB.prepare(
    `SELECT s.id,
            s.slug,
            s.role,
            s.category,
            a.started_at
       FROM board_seat_assignments a
       JOIN board_members s ON s.id = a.seat_id
      WHERE a.member_id = ?
        AND a.ended_at IS NULL
        AND s.is_active = 1
      ORDER BY s.sort_order ASC`,
  )
    .bind(authed.member.id)
    .all<{ id: string }>()
  const seats = results ?? []

  // Regions each seat covers, and the clubs its holder manages because of
  // them. Both empty for everyone but regional representatives.
  let managedClubs: Array<{ id: string; name: string; region: string | null }> = []
  if (seats.length > 0) {
    const { results: regionRows } = await ctx.env.DB.prepare(
      `SELECT r.seat_id, r.region
         FROM seat_regions r
         JOIN board_seat_assignments a ON a.seat_id = r.seat_id
        WHERE a.member_id = ? AND a.ended_at IS NULL
        ORDER BY r.region`,
    ).bind(authed.member.id).all<{ seat_id: string; region: string }>()
    for (const seat of seats as Array<{ id: string; regions?: string[] }>) {
      seat.regions = (regionRows ?? []).filter((r) => r.seat_id === seat.id).map((r) => r.region)
    }

    const ids = await getRegionalClubIds(ctx.env.DB, authed.member.id)
    if (ids.length > 0) {
      const { results: clubs } = await ctx.env.DB.prepare(
        `SELECT id, name, region FROM clubs
          WHERE id IN (${ids.map(() => '?').join(', ')})
          ORDER BY region, name`,
      ).bind(...ids).all<{ id: string; name: string; region: string | null }>()
      managedClubs = clubs ?? []
    }
  }

  return jsonResponse({ seats, managedClubs })
}