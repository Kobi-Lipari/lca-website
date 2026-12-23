// functions/api/practice.ts
//
// TEST COPY, NOT FOR MERGE. What the buttons on /practice do: load, reset and
// clear the made-up events, and give the signed-in person a part in them.
// Every call needs the key in the page's own link, kept here only as its
// SHA-256. It answers on the test database alone: the copy's own SITE_URL
// must be set, and site_settings must hold the row that marks that database.
import type { Env } from '../types'
import { isResponse, requireAuthedMember } from '../utils/auth'
import { errorResponse, jsonResponse } from '../utils/response'
import { PRACTICE_SQL } from '../utils/practiceSql'

const KEY_SHA256 = '703596c363224572c041615db17f7e8fb645db7d46f380d6efc107ca95fe39a6'
const NEWT = 'practice-reg-a0-12'
const PARTS = ['player', 'parent', 'director'] as const
type Part = (typeof PARTS)[number]
interface Roles { player: string | null; parent: string | null; directors: string[] }

async function refused(request: Request, env: Env): Promise<Response | null> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request.headers.get('X-Practice-Key') ?? ''))
  const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
  if (hex !== KEY_SHA256) return errorResponse('This page opens from its full link only. Use the link you were given.', 403)
  const mark = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'practice.database'").first<{ value: string }>()
  if (!env.SITE_URL?.startsWith('https://test-copy-') || mark?.value !== 'lca-db-preview') return errorResponse('This is not the test copy, so nothing was changed.', 409)
  return null
}

async function readRoles(db: D1Database): Promise<Roles> {
  const row = await db.prepare("SELECT value FROM site_settings WHERE key = 'practice.roles'").first<{ value: string }>()
  const saved = row ? (JSON.parse(row.value) as Partial<Roles>) : {}
  return { player: saved.player ?? null, parent: saved.parent ?? null, directors: saved.directors ?? [] }
}

const run = (db: D1Database, name: keyof typeof PRACTICE_SQL) => db.batch(PRACTICE_SQL[name].map((sql) => db.prepare(sql)))

async function state(db: D1Database, me: string | null): Promise<Response> {
  const events = await db.prepare(`SELECT t.id, t.name, t.date, t.end_date AS endDate,
      (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id) AS players
    FROM tournaments t WHERE t.id LIKE 'practice-%' ORDER BY t.date`).all()
  const roles = await readRoles(db)
  const seat = await db.prepare('SELECT member_id AS id FROM registrations WHERE id = ?').bind(NEWT).first<{ id: string }>()
  return jsonResponse({
    events: events.results,
    // Louisiana's day, so the page can say when the events were loaded for an earlier day.
    today: new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10),
    parts: me ? { player: seat?.id === me, parent: roles.parent === me, director: roles.directors.includes(me) } : null,
  }, 200, { 'Cache-Control': 'no-store' })
}

const signedIn = async (request: Request, env: Env): Promise<string | Response | null> => {
  if (!request.headers.get('Authorization')) return null
  const authed = await requireAuthedMember(request, env)
  return isResponse(authed) ? authed : authed.member.id
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = await refused(request, env)
  if (no) return no
  const me = await signedIn(request, env)
  return me instanceof Response ? me : state(env.DB, me)
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const no = await refused(request, env)
  if (no) return no
  const me = await signedIn(request, env)
  if (me instanceof Response) return me
  const body = (await request.json().catch(() => null)) as { step?: string; part?: Part; on?: boolean } | null

  if (body?.step === 'clear' || body?.step === 'load' || body?.step === 'roles') {
    await run(env.DB, body.step)
    return state(env.DB, me)
  }
  if (body?.part && PARTS.includes(body.part)) {
    if (!me) return errorResponse('Sign in on this copy first.', 401)
    const roles = await readRoles(env.DB)
    if (body.part === 'director') roles.directors = [...roles.directors.filter((id) => id !== me), ...(body.on ? [me] : [])]
    else if (body.on) roles[body.part] = me
    else if (roles[body.part] === me) roles[body.part] = null
    await env.DB.prepare("INSERT INTO site_settings (key, value) VALUES ('practice.roles', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify(roles)).run()
    await run(env.DB, 'roles')
    return state(env.DB, me)
  }
  return errorResponse('Unknown step.', 400)
}
