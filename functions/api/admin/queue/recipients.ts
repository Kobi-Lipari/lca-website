// functions/api/admin/queue/recipients.ts
//
// GET /api/admin/queue/recipients  who gets the morning Needs attention email besides every LCA admin, and what can be chosen
// PUT /api/admin/queue/recipients  { roles, seats, members }  the extras as they should be; the answer is the page again
//
// The email itself is sent by the daily-emails worker (functions/utils/admin/queueNotice.ts). An LCA admin with the second
// sign-in step only, for reading and for changing (requireAdmin). LCA admins always get the email and are not stored: a role
// of lca_admin is refused, so they cannot be removed. The extras are chosen from lists the server holds, never typed: a role
// (LCA Officer, LCA Observer), a board seat in use, or a member account picked by name; an unknown seat or member is refused.
// The answer names no address. A change to what is already kept writes nothing; any other is written with its log row in one
// batch, so a change is never kept without its log row: the admin log's 'needs_attention_recipients_set', with who, when and
// what was added and removed, in words.
import type { Env } from '../../../types'
import { queueRecipientsRequestSchema, type QueueRecipientsResponse } from '../../../../domain/contracts/adminHome'
import {
  EXTRA_ROLES, EXTRA_ROLE_WORDS, RECIPIENTS_KEY, cleanRecipients, type ExtraRole, type NeedsAttentionRecipients,
} from '../../../../domain/admin/needsAttentionMail'
import { auditId } from '../../../utils/admin/auditId'
import { readExtras, resolveRecipients } from '../../../utils/admin/queueNotice'
import { isResponse, requireAdmin } from '../../../utils/auth'
import { errorResponse, handleOptions, jsonResponse, parseBody } from '../../../utils/response'

/** The admin log's action for a change of who gets the email. */
export const RECIPIENTS_ACTION = 'needs_attention_recipients_set'

const NO_STORE = { 'Cache-Control': 'no-store' }

export const UNKNOWN_SEAT_WORDS = 'One of the chosen board seats was not found.'
export const UNKNOWN_MEMBER_WORDS = 'One of the chosen people was not found, or has no email address on file.'

export const onRequestOptions: PagesFunction<Env> = async () => handleOptions()

interface SeatRow { slug: string; role: string }

/** Every board seat in use, by name. */
async function seatsInUse(db: D1Database): Promise<SeatRow[]> {
  const { results } = await db
    .prepare(`SELECT slug, role FROM board_members WHERE is_active = 1 AND slug IS NOT NULL AND slug != '' ORDER BY sort_order, role`)
    .all<SeatRow>()
  return results ?? []
}

async function membersNamed(db: D1Database, ids: string[]): Promise<Array<{ id: string; name: string }>> {
  if (ids.length === 0) return []
  const { results } = await db
    .prepare(`SELECT id, full_name FROM members WHERE email LIKE '%@%' AND id IN (${ids.map(() => '?').join(', ')})`)
    .bind(...ids)
    .all<{ id: string; full_name: string | null }>()
  const byId = new Map((results ?? []).map((r) => [r.id, r.full_name?.trim() || 'A member']))
  return ids.filter((id) => byId.has(id)).map((id) => ({ id, name: byId.get(id)! }))
}

async function page(db: D1Database, extras: NeedsAttentionRecipients): Promise<QueueRecipientsResponse> {
  const seats = await seatsInUse(db)
  const words = new Map(seats.map((s) => [s.slug, s.role]))
  const recipients = await resolveRecipients(db, extras)
  return {
    admins: recipients.filter((r) => r.admin).length,
    people: recipients.length,
    roles: extras.roles.map((value) => ({ value, label: EXTRA_ROLE_WORDS[value] })),
    seats: extras.seats.filter((slug) => words.has(slug)).map((slug) => ({ slug, label: words.get(slug)! })),
    members: await membersNamed(db, extras.members),
    options: {
      roles: EXTRA_ROLES.map((value) => ({ value, label: EXTRA_ROLE_WORDS[value] })),
      seats: seats.map((s) => ({ slug: s.slug, label: s.role })),
    },
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authed = await requireAdmin(context.request, context.env)
  if (isResponse(authed)) return authed
  return jsonResponse(await page(context.env.DB, await readExtras(context.env.DB)), 200, NO_STORE)
}

/** What a change added and removed, in words, for the log: roles, seats and people by name, never an address. */
function changeWords(before: NeedsAttentionRecipients, after: NeedsAttentionRecipients, seatWords: Map<string, string>, names: Map<string, string>) {
  const word = {
    role: (v: string) => EXTRA_ROLE_WORDS[v as ExtraRole] ?? v,
    seat: (v: string) => `${seatWords.get(v) ?? v} seat`,
    member: (v: string) => names.get(v) ?? 'A member',
  }
  const diff = (a: string[], b: string[], f: (v: string) => string) => a.filter((v) => !b.includes(v)).map(f)
  return {
    added: [...diff(after.roles, before.roles, word.role), ...diff(after.seats, before.seats, word.seat), ...diff(after.members, before.members, word.member)],
    removed: [...diff(before.roles, after.roles, word.role), ...diff(before.seats, after.seats, word.seat), ...diff(before.members, after.members, word.member)],
  }
}

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const env = context.env
  const authed = await requireAdmin(context.request, env)
  if (isResponse(authed)) return authed

  const body = await parseBody(context.request, queueRecipientsRequestSchema)
  if (body instanceof Response) return body
  const clean = cleanRecipients(body)
  if (clean.error !== null) return errorResponse(clean.error, 400)
  const next = clean.value

  const seats = await seatsInUse(env.DB)
  const seatWords = new Map(seats.map((s) => [s.slug, s.role]))
  if (!next.seats.every((slug) => seatWords.has(slug))) return errorResponse(UNKNOWN_SEAT_WORDS, 400)
  const people = await membersNamed(env.DB, next.members)
  if (people.length !== next.members.length) return errorResponse(UNKNOWN_MEMBER_WORDS, 400)

  const before = await readExtras(env.DB)
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i])
  const unchanged = same([...before.roles].sort(), [...next.roles].sort()) && same([...before.seats].sort(), [...next.seats].sort()) && same([...before.members].sort(), [...next.members].sort())
  if (!unchanged) {
    const oldNames = new Map((await membersNamed(env.DB, before.members)).map((m) => [m.id, m.name]))
    for (const m of people) oldNames.set(m.id, m.name)
    const { added, removed } = changeWords(before, next, seatWords, oldNames)
    const db = env.DB
    await db.batch([
      db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(RECIPIENTS_KEY, JSON.stringify(next), authed.member.id),
      db
        .prepare(`INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_label, detail) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(auditId(), authed.member.id, authed.member.email, RECIPIENTS_ACTION, 'Needs attention email', JSON.stringify({ added, removed })),
    ])
  }
  return jsonResponse(await page(env.DB, await readExtras(env.DB)), 200, NO_STORE)
}
