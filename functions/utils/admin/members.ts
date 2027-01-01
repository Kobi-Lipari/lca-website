import type { Env, MemberRow } from '../../types'
import { syncSupabaseUserMetadata } from '../supabase'
import { joinName, splitName, tidyName, type NameCheck } from '../../../domain/members/nameParts'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import { dropLostPlayerFollows } from '../live/alertsDb'
import { isMissingTableOrColumn } from '../clubs/migrationLag'
import { pausedNow } from '../pauses'
import { isValidUscfId } from '../uscf'
import { noteSavedId } from '../membership/uscfNames'
import { addressChanged, carryChoicesStatements } from '../mail/carryChoices'
import { normalizeAddress } from '../../../domain/mail/address'

/**
 * The one log line when a name's two parts cannot be read or written because
 * the columns of migration 0087 are not there yet (the site's build can reach
 * production before the migration run); it names no one.
 */
export const NAME_PARTS_LAGGING_LOG = "a member's name: the first and last name columns of migration 0087 are not there yet, so the name is kept as one line"

/**
 * Runs `withParts`. When it fails because migration 0087's columns are not
 * there yet, writes NAME_PARTS_LAGGING_LOG and runs `without`, which reads or
 * writes the name as one line, as before 0087. Any other error is thrown.
 * Every path that writes a name is live with every switch off, so each goes
 * through this; a name kept as one line is split later, with the rest.
 */
export async function withNameParts<T>(withParts: () => Promise<T>, without: () => Promise<T>): Promise<T> {
  try {
    return await withParts()
  } catch (err) {
    if (!isMissingTableOrColumn(err)) throw err
    console.warn(NAME_PARTS_LAGGING_LOG)
    return without()
  }
}

export async function getMemberById(
  db: D1Database,
  id: string,
): Promise<MemberRow | null> {
  return db
    .prepare('SELECT * FROM members WHERE id = ?')
    .bind(id)
    .first<MemberRow>()
}

/** The sample rows the first migrations wrote (0002): no sign-in has their ids, so none of them is anybody's account. */
const SAMPLE_ROWS = '00000000-0000-4000-8000-0000000000%'

/**
 * Whether another account already holds this US Chess ID. A walk-in guest's row does not count, nor a sample row: neither has a login, and
 * the player it names may claim their ID when they make an account. The family pages hold the same rule for a child.
 */
export async function uscfIdTaken(db: D1Database, uscfId: string, selfId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 FROM members WHERE uscf_id = ? AND id != ? AND id NOT LIKE ? AND role != 'guest' LIMIT 1")
    .bind(uscfId, selfId, SAMPLE_ROWS)
    .first()
  return row !== null
}

/** Thrown where a first sign-in would make a member record while new sign-ups are paused (sitePauses). Nothing was written. */
export class SignupsPausedError extends Error {
  constructor() {
    super('new sign-ups are paused')
  }
}

/**
 * The member record for a signed-in person, made on their first sign-in. While new sign-ups are paused on Admin a
 * person with no record gets none and SignupsPausedError is thrown, unless `byAdmin` says an admin is adding them.
 */
export async function upsertMemberFromAuth(
  db: D1Database,
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> },
  env?: Env,
  byAdmin = false,
): Promise<MemberRow> {
  const existing = await getMemberById(db, user.id)
  if (!existing && !byAdmin && (await pausedNow(db, 'signupsPaused'))) throw new SignupsPausedError()
  const email = user.email ?? existing?.email ?? ''

  if (existing) {
    // Only the email. user_metadata is a snapshot taken at signup that
    // nothing ever writes back to — not the profile form, not the admin
    // panel, both of which write to D1. Letting it win here meant every
    // auth state change silently reverted a member's own edits, and
    // AuthContext fires POST /api/me on each one, so a page load was
    // enough. Email is the exception: it changes through Supabase's own
    // confirmation flow, so the auth record is genuinely ahead of D1.
    await moveMemberEmail(db, existing, email)
  } else {
    // Two requests can both find no row here (a first sign-in asks more than
    // once), so the insert leaves a row the other one made as it is.
    // No row yet, so metadata is all there is to seed one from: the first
    // and last name when the sign-up form gave them, else the one-line name,
    // else the address, whose name is only ever a guess to check.
    const meta = user.user_metadata ?? {}
    // It is what was sent at sign-up, so it is held to the same rules as a name saved on the profile.
    const usable = (stored: StoredName | null) => (stored && !validateFullName(stored.fullName) ? stored : null)
    const typed = usable(storedNameFromParts(meta.first_name, meta.last_name))
    const line = typeof meta.full_name === 'string' ? meta.full_name : ''
    const name = typed
      ?? usable(tidyName(line) ? storedNameFromLine(line) : null)
      ?? storedNameFromLine((user.email?.split('@')[0] || 'Member').slice(0, MAX_NAME_LENGTH), { guessFrom: user.email })
    // The sign-up's own record is written by whoever signed up, so only an 8 digit ID no other account holds is taken
    // from it: else the row is made without one, and the profile form then says why. An admin's invite writes what the
    // admin typed.
    let uscfId = (user.user_metadata?.uscf_id as string | undefined) ?? null
    if (uscfId !== null && !byAdmin) {
      uscfId = typeof uscfId === 'string' && isValidUscfId(uscfId) ? uscfId.trim() : null
      if (uscfId !== null && await uscfIdTaken(db, uscfId, user.id)) uscfId = null
    }
    await withNameParts(
      () => db
        .prepare(
          `INSERT INTO members (id, email, full_name, first_name, last_name, name_check, uscf_id, membership_status, role)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'none', 'member')
           ON CONFLICT (id) DO NOTHING`,
        )
        .bind(user.id, email, name.fullName, name.firstName, name.lastName, name.nameCheck, uscfId)
        .run(),
      () => db
        .prepare(
          `INSERT INTO members (id, email, full_name, uscf_id, membership_status, role)
           VALUES (?, ?, ?, ?, 'none', 'member')
           ON CONFLICT (id) DO NOTHING`,
        )
        .bind(user.id, email, name.fullName, uscfId)
        .run(),
    )
    // The name US Chess has for the ID is compared with this one: by the page's own lookup soon, or by the nightly run.
    if (uscfId) await noteSavedId(db, user.id, uscfId)
  }

  const member = await getMemberById(db, user.id)
  if (!member) {
    throw new Error('Failed to upsert member')
  }

  if (env) {
    const metaRole = user.user_metadata?.role as string | undefined
    if (metaRole !== member.role || user.user_metadata?.club_id !== member.club_id) {
      await syncSupabaseUserMetadata(env, user.id, {
        role: member.role,
        club_id: member.club_id,
      })
    }
  }

  return member
}

/**
 * Writes the sign-in's address to the member's row, on every sync. When the address has changed, in the same batch:
 * each child's profile that holds the old address takes the new one, so mail about a child still reaches the person who
 * manages them, and the member's choices about optional email go with them (utils/mail/carryChoices.ts). All or
 * nothing, so a failed write is tried again whole at the next sync.
 */
async function moveMemberEmail(db: D1Database, existing: MemberRow, email: string): Promise<void> {
  const writes = [
    db.prepare(`UPDATE members SET email = ? WHERE id = ?`).bind(email, existing.id),
    ...carryChoicesStatements(db, existing.email, email),
  ]
  if (addressChanged(existing.email, email)) {
    writes.push(db.prepare(`UPDATE members SET email = ? WHERE guardian_id = ? AND lower(trim(email)) = ?`).bind(email, existing.id, normalizeAddress(existing.email)))
  }
  await db.batch(writes)
}

/** The words that refuse taking the LCA admin role from the only account that holds it. */
export const LAST_ADMIN_WORDS = 'This is the only LCA admin account. Make someone else an LCA admin first.'

/** The sample admin row the first migrations wrote (0002): no sign-in has its id, so it is nobody who could act. */
export const SEEDED_ADMIN_ID = '00000000-0000-4000-8000-000000000001'

/**
 * SQL, true when the member ?1 is an LCA admin and no other account that can sign in is one: a child's profile and the
 * sample row have no login, so they are not counted.
 */
export const ONLY_ADMIN_SQL = `(EXISTS (SELECT 1 FROM members WHERE id = ?1 AND role = 'lca_admin')
  AND NOT EXISTS (SELECT 1 FROM members WHERE id != ?1 AND id != '${SEEDED_ADMIN_ID}' AND role = 'lca_admin' AND guardian_id IS NULL))`

/** Sets a member's role. Answers 'last_admin', having changed nothing, when it would leave the site with no LCA admin. */
export async function updateMemberRole(
  db: D1Database,
  env: Env,
  memberId: string,
  role: string,
): Promise<MemberRow | null | 'last_admin'> {
  const existing = await getMemberById(db, memberId)
  if (!existing) return null

  // The check is part of the write, so two admins taking the role from each other at once cannot both succeed.
  const done = await db
    .prepare(`UPDATE members SET role = ?2 WHERE id = ?1 AND (?2 = 'lca_admin' OR NOT ${ONLY_ADMIN_SQL})`)
    .bind(memberId, role)
    .run()
  if ((done.meta?.changes ?? 0) === 0) return 'last_admin'

  const updated = await getMemberById(db, memberId)
  if (updated) {
    await syncSupabaseUserMetadata(env, memberId, {
      role: updated.role,
      club_id: updated.club_id,
    })
  }
  return updated
}

export async function updateMemberClub(
  db: D1Database,
  env: Env,
  memberId: string,
  clubId: string | null,
): Promise<MemberRow | null> {
  const existing = await getMemberById(db, memberId)
  if (!existing) return null

  await db
    .prepare('UPDATE members SET club_id = ? WHERE id = ?')
    .bind(clubId, memberId)
    .run()

  const updated = await getMemberById(db, memberId)
  if (updated) {
    await syncSupabaseUserMetadata(env, memberId, {
      role: updated.role,
      club_id: updated.club_id,
    })
  }
  return updated
}

/** Long enough for any real name, short enough to keep tables and emails sane. */
export const MAX_NAME_LENGTH = 100

/**
 * Validates a display name. Returns an error message, or null when it is fine.
 *
 * Shared by the admin endpoint and the member-facing one. They used to differ:
 * the admin route checked emptiness and length, and PATCH /api/me — the one
 * members actually use — checked nothing at all, so a blank or 10,000-character
 * name went straight into the table and from there into every email.
 */
export function validateFullName(value: string): string | null {
  if (!value.trim()) return 'A name is required'
  // A name is one line. A line break or another control character inside it would break the rows of a downloaded
  // file and the lines of an email's subject.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(value.trim())) return 'A name cannot hold a line break'
  if (value.trim().length > MAX_NAME_LENGTH) {
    return `Name must be ${MAX_NAME_LENGTH} characters or fewer`
  }
  return null
}

/** A name as the members row stores it: the one line, and its two parts with how they came to be. */
export interface StoredName {
  fullName: string
  firstName: string | null
  lastName: string | null
  nameCheck: NameCheck | null
  /** Set when the name came as one line: that line, tidied. */
  line?: string
}

/**
 * The name to write over a row's own: the row's own, parts and all, when
 * the one line sent is the line the row already holds, so saving a form that
 * still sends one line never undoes parts a person typed or confirmed; else
 * the name sent.
 */
export function nameToWrite(existing: Pick<MemberRow, 'full_name' | 'first_name' | 'last_name' | 'name_check'>, name: StoredName): StoredName {
  const own = existing.first_name != null || existing.last_name != null
  if (own && name.line !== undefined && name.line === tidyName(existing.full_name)) {
    return {
      fullName: existing.full_name,
      firstName: existing.first_name ?? null,
      lastName: existing.last_name ?? null,
      nameCheck: existing.name_check ?? null,
    }
  }
  return name
}

/**
 * A one-line name as it is stored: the line as given, trimmed, as before the
 * parts existed, and beside it the parts the rules of
 * domain/members/nameParts.ts make of it, 'auto' when they are sure and
 * 'check' when not. With `rewriteSure`, a sure split also writes the line
 * again from its parts, so "Sample, Ava" is kept as "Ava Sample"; only
 * Admin's split step of the stored names asks for that. The placeholder of
 * an account made ahead keeps no parts; text with no letters is kept whole as
 * the first name, to check. `guessFrom` is other text to guess the parts
 * from, such as the address a name was taken from; such a guess is always to
 * check.
 */
export function storedNameFromLine(line: string, options: { guessFrom?: string; rewriteSure?: boolean } = {}): StoredName {
  const fullName = line.trim()
  const tidy = tidyName(fullName)
  const split = splitName(options.guessFrom ?? fullName) ?? (options.guessFrom === undefined ? null : splitName(fullName))
  if (!split) {
    if (!tidy || tidy === PAST_MEMBER_NAME) return { fullName, firstName: null, lastName: null, nameCheck: null, line: tidy }
    // Text with no letters to split: kept whole as the first name, for a person to check.
    return { fullName, firstName: tidy, lastName: '', nameCheck: 'check', line: tidy }
  }
  const nameCheck = split.check === 'auto' && options.guessFrom === undefined ? 'auto' : 'check'
  const stored = nameCheck === 'auto' && options.rewriteSure ? joinName(split.first, split.last) : fullName
  return { fullName: stored, firstName: split.first, lastName: split.last, nameCheck, line: tidy }
}

/**
 * A first and last name a person typed, as it is stored and marked
 * confirmed, or null when neither part holds text. Either part may be
 * empty, for a person with one name.
 */
export function storedNameFromParts(first: unknown, last: unknown): StoredName | null {
  const firstName = typeof first === 'string' ? tidyName(first) : ''
  const lastName = typeof last === 'string' ? tidyName(last) : ''
  if (!firstName && !lastName) return null
  return { fullName: joinName(firstName, lastName), firstName, lastName, nameCheck: 'confirmed' }
}

/** What a request may send for a name: one line, or the two parts. */
export interface NameFields {
  fullName?: unknown
  firstName?: unknown
  lastName?: unknown
}

/**
 * The name a request sends, as it is stored, or the words that say what is
 * wrong with it, or null when it sends no name. The two parts win over the
 * one line when both are sent. Each part must be text when sent; at least
 * one must hold some, and together they keep to MAX_NAME_LENGTH.
 */
export function readName(body: NameFields | null | undefined): { name: StoredName } | { error: string } | null {
  if (!body) return null
  if (body.firstName !== undefined || body.lastName !== undefined) {
    const bad = (v: unknown) => v !== undefined && v !== null && typeof v !== 'string'
    if (bad(body.firstName) || bad(body.lastName)) return { error: 'A first or last name must be text' }
    const name = storedNameFromParts(body.firstName, body.lastName)
    if (!name) return { error: 'A name is required' }
    const problem = validateFullName(name.fullName)
    return problem ? { error: problem } : { name }
  }
  if (body.fullName !== undefined) {
    if (typeof body.fullName !== 'string') return { error: 'A name is required' }
    const problem = validateFullName(body.fullName)
    return problem ? { error: problem } : { name: storedNameFromLine(body.fullName) }
  }
  return null
}

export async function updateMemberProfile(
  db: D1Database,
  id: string,
  data: { name?: StoredName; uscfId?: string | null },
): Promise<MemberRow | null> {
  const existing = await getMemberById(db, id)
  if (!existing) return null

  // A name not sent, or the same line again, keeps the row's own, parts and all.
  const name = nameToWrite(existing, data.name ?? { fullName: existing.full_name, firstName: null, lastName: null, nameCheck: null, line: tidyName(existing.full_name) })
  const uscfId = data.uscfId !== undefined ? data.uscfId : existing.uscf_id
  await withNameParts(
    () => db
      .prepare('UPDATE members SET full_name = ?, first_name = ?, last_name = ?, name_check = ?, uscf_id = ? WHERE id = ?')
      .bind(name.fullName, name.firstName, name.lastName, name.nameCheck, uscfId, id)
      .run(),
    () => db.prepare('UPDATE members SET full_name = ?, uscf_id = ? WHERE id = ?').bind(name.fullName, uscfId, id).run(),
  )
  if (uscfId !== existing.uscf_id) await dropLostPlayerFollows(db, [existing.uscf_id])

  return getMemberById(db, id)
}
