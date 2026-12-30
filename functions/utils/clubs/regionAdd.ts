// functions/utils/clubs/regionAdd.ts
//
// A regional representative adds a club, POST /api/workspace/region: the holder of an active
// regional seat, in a region their own seat covers and in no other, whatever
// their role (an LCA admin without such a seat uses Admin's Clubs, POST
// /api/admin/clubs). The name, town and page address follow that create's own
// rules. The club is listed at once, stamped as checked by the person, since
// they have just written it down. "Where it meets" is its first place, "when
// it meets" its statement of how it meets; both are copied into today's
// fields by the listing save's own rule (functions/utils/clubs/save.ts). The
// LCA admins are each sent one email, and the activity log gets a row. A club
// with the same name or in the same town is answered 409 with those clubs, so
// the person can look before adding; `addAnyway` passes it.
import type { Env } from '../../types'
import { adminStepMissing, isResponse, requireAuthedMember } from '../auth'
import { errorResponse, jsonResponse, parseBody } from '../response'
import { recordAdminAction } from '../admin/audit'
import { trySendEmail } from '../email'
import { resolveSiteUrl } from '../site'
import { seatRegionsCovered } from './clubRequests'
import { clubAddedEmail, lcaAdmins } from './emails'
import { locationLine, storedText } from './save'
import { newClubProblem, takenAddresses } from '../../api/admin/clubs'
import { slugFor, uniqueSlug } from '../../../domain/clubs/slug'
import { regionAddClubRequestSchema, type SimilarClub } from '../../../domain/contracts/clubs'

/** The 403 for a region none of the person's seats covers. */
export const NOT_YOUR_REGION = 'You can add a club only in a region your seat covers.'

/** The 409's words; the clubs come beside them. */
export const LOOKS_LISTED = 'A club with a similar name or in the same town is already listed.'

/** The pause between one admin's email and the next. */
const SEND_INTERVAL_MS = 400

/** A name or town as it is compared: lower case, letters and digits alone. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** A club's name without the words most names share; the whole name when nothing else is left. */
const nameKey = (name: string) => plain(name).split(' ').filter((word) => !['the', 'chess', 'club'].includes(word)).join(' ') || plain(name)

/** The listed clubs with this name or in this town, those with the name first, five at most. */
async function similarClubs(db: D1Database, name: string, city: string): Promise<SimilarClub[]> {
  const { results } = await db.prepare('SELECT id, name, city, region FROM clubs ORDER BY name, id').all<SimilarClub>()
  const sameName = results.filter((club) => nameKey(club.name) === nameKey(name))
  const sameTown = results.filter((club) => !sameName.includes(club) && plain(club.city) === plain(city))
  return [...sameName, ...sameTown].slice(0, 5)
}

/** The POST of /api/workspace/region, after the handler's own switch check: `closedForSeats` is the words for a person with no seat. */
export async function addRegionClub(context: Parameters<PagesFunction<Env>>[0], closedForSeats: string): Promise<Response> {

  const authResult = await requireAuthedMember(context.request, context.env)
  if (isResponse(authResult)) return authResult
  const { member } = authResult
  if (member.role === 'guest') return errorResponse(closedForSeats, 403)
  const step = adminStepMissing(context.request, member)
  if (step) return step

  const db = context.env.DB
  const regions = await seatRegionsCovered(db, member.id)
  if (regions.length === 0) return errorResponse(closedForSeats, 403)

  const body = await parseBody(context.request, regionAddClubRequestSchema)
  if (isResponse(body)) return body
  if (!regions.includes(body.region)) return errorResponse(NOT_YOUR_REGION, 403)
  const name = body.name.trim()
  const city = body.city.trim()
  const problem = newClubProblem(name, city)
  if (problem) return errorResponse(problem, 400)

  if (!body.addAnyway) {
    const similar = await similarClubs(db, name, city)
    if (similar.length > 0) return jsonResponse({ error: LOOKS_LISTED, similar }, 409)
  }

  const where = storedText(body.where)
  const when = storedText(body.when)
  const lat = body.point ? Math.round(body.point.lat * 1e6) / 1e6 : null
  const lng = body.point ? Math.round(body.point.lng * 1e6) / 1e6 : null
  const { taken } = await takenAddresses(db)
  const id = uniqueSlug(slugFor(name), taken)

  const statements = [
    db.prepare(
      `INSERT INTO clubs (id, name, city, region, slug, location, latitude, longitude, how_we_meet_text, meeting_schedule,
                          told_updated_at, told_by, last_confirmed_at, confirmed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, datetime('now'), ?)`,
    ).bind(id, name, city, body.region, id, where ? locationLine({ name: where }) : null, lat, lng, when, when, member.id, member.id),
  ]
  if (where) {
    statements.push(
      db.prepare('INSERT INTO club_places (club_id, name, latitude, longitude, sort) VALUES (?, ?, ?, ?, 0)').bind(id, where, lat, lng),
    )
  }
  await db.batch(statements)

  await recordAdminAction(db, member, { action: 'club_create', targetLabel: name, detail: { id, city, region: body.region, from: 'my_region' } })

  // The admins' emails go after the answer; a send that fails is logged by the sender and the club stays.
  context.waitUntil((async () => {
    try {
      const message = clubAddedEmail({
        siteUrl: resolveSiteUrl(context.env, context.request), clubId: id, clubName: name, city, region: body.region, addedBy: member.full_name,
      })
      const admins = (await lcaAdmins(db)).filter((admin) => admin.id !== member.id)
      for (const [index, admin] of admins.entries()) {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, SEND_INTERVAL_MS))
        await trySendEmail(context.env, { ...message, to: admin.email })
      }
    } catch (err) {
      console.warn('club added from My region: the admins could not be emailed:', err instanceof Error ? err.message : String(err))
    }
  })())

  return jsonResponse({ club: { id, name, city, region: body.region } }, 201)
}
