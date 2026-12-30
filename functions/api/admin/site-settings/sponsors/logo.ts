// functions/api/admin/site-settings/sponsors/logo.ts
//
// POST   /api/admin/site-settings/sponsors/logo  the picture's bytes as the body  stores it; answers { logo, width, height }
// DELETE /api/admin/site-settings/sponsors/logo  { logo }  removes a stored picture nothing saved uses; answers { deleted }
//
// The logo upload of Admin's Site settings, Sponsors group (sponsors). An LCA admin, the President seat's holder or the Media
// manager seat's holder, the seats with the second sign-in step only while the authenticator switch is on (requireSponsorManager), as for saving the sponsors. Both answer 404 while SITE_SETTINGS_ON or SPONSORS_ON is unset, before
// anything else. A call counts against an hourly limit for the member.
//
// A picture is checked by its own bytes (domain/settings/sponsorLogo.ts): a PNG, JPEG or WebP of at most 2 MB, from 200
// to 600 pixels wide; the admin form shrinks a wider one first. It is stored in the same R2 bucket as the club logos
// (CLUB_LOGOS) under sponsors/<random id>.<ext>, and the answer is the site's own address for it, which the form puts in
// the sponsor's logo field (GET /api/sponsor-logos/<id>.<ext> serves it). Each upload and each removal writes the admin
// log's 'site_setting_set' row, with who and when and the words for the change.
//
// A removal never deletes a picture the saved sponsors still use; saving the sponsors deletes the pictures it stops using.
import type { Env } from '../../../../types'
import { LOGO_CONTENT_TYPES, LOGO_EXTENSIONS, LOGO_MAX_BYTES, LOGO_WORDS, logoProblem, ownLogoKey, sniffLogo } from '../../../../../domain/settings/sponsorLogo'
import { SPONSORS_LABEL } from '../../../../../domain/settings/sponsors'
import { auditId } from '../../../../utils/admin/auditId'
import { isResponse, requireSponsorManager } from '../../../../utils/auth'
import { limit } from '../../../../utils/rateLimit'
import { errorResponse, handleOptions, jsonResponse } from '../../../../utils/response'
import { SITE_SETTINGS_ON, SPONSORS_ON } from '../../../../utils/siteSettingsSwitch'
import { readSponsors } from '../../../../utils/sponsors'
import { SITE_SETTING_ACTION } from '../../site-settings'

/** How many uploads and removals one admin may make in an hour. */
export const LOGO_CALLS_PER_HOUR = 60

const NO_STORE = { 'Cache-Control': 'no-store' }

const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

function logRow(env: Env, member: { id: string; email: string }, from: string, to: string) {
  return env.DB
    .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(auditId(), member.id, member.email, SITE_SETTING_ACTION, SPONSORS_LABEL, JSON.stringify({ setting: 'sponsors', from, to, events: [], reason: null }))
}

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SPONSORS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSponsorManager(context.request, env)
  if (isResponse(authed)) return authed
  const counted = await limit(env, context.request, 'admin/sponsor-logo', { perHour: LOGO_CALLS_PER_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? LOGO_WORDS.tooMany : counted.error, counted.status)

  // A declared size over the limit is refused before the body is read.
  const declared = Number(context.request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > LOGO_MAX_BYTES) return errorResponse(LOGO_WORDS.big, 413)
  const bytes = new Uint8Array(await context.request.arrayBuffer())
  const problem = logoProblem(bytes)
  if (problem) return errorResponse(problem, problem === LOGO_WORDS.big ? 413 : 400)

  const info = sniffLogo(bytes)!
  const name = `${randomId()}.${LOGO_EXTENSIONS[info.type]}`
  await env.CLUB_LOGOS.put(`sponsors/${name}`, bytes, { httpMetadata: { contentType: LOGO_CONTENT_TYPES[info.type] } })
  await logRow(env, authed.member, 'No picture', `Logo picture uploaded (${info.width} by ${info.height} pixels)`).run()
  return jsonResponse({ logo: `/api/sponsor-logos/${name}`, width: info.width, height: info.height }, 200, NO_STORE)
}

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  if (!SITE_SETTINGS_ON || !SPONSORS_ON) return errorResponse('Not found', 404)
  const env = context.env
  const authed = await requireSponsorManager(context.request, env)
  if (isResponse(authed)) return authed
  const counted = await limit(env, context.request, 'admin/sponsor-logo', { perHour: LOGO_CALLS_PER_HOUR, key: authed.member.id })
  if (!counted.ok) return errorResponse(counted.status === 429 ? LOGO_WORDS.tooMany : counted.error, counted.status)

  let logo: unknown
  try {
    logo = ((await context.request.json()) as { logo?: unknown }).logo
  } catch {
    return errorResponse('Say which picture to remove.', 400)
  }
  const key = typeof logo === 'string' ? ownLogoKey(logo) : null
  if (!key || typeof logo !== 'string') return errorResponse('That is not a picture kept on this site.', 400)

  // A picture the saved sponsors use stays until a save stops using it.
  const saved = (await readSponsors(env.DB))?.value.sponsors ?? []
  if (saved.some((s) => s.logo === logo)) return jsonResponse({ deleted: false }, 200, NO_STORE)

  await env.CLUB_LOGOS.delete(key)
  await logRow(env, authed.member, 'Logo picture uploaded', 'Logo picture removed').run()
  return jsonResponse({ deleted: true }, 200, NO_STORE)
}
