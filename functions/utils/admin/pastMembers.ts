// functions/utils/admin/pastMembers.ts
//
// Admin's "Add past members" (decision 103): for each address that has no
// account, a sign-in user made through the sign-in service's admin API with
// no password and no email sent, and a member row with the same id,
// membership expired with no expiry date, role member and the placeholder
// name of domain/members/pastMember.ts. The person claims the account later
// with Forgot password and the "Finish your profile" step.
//
// Nothing here logs an address or the sign-in service's own words: a
// failure is logged by its code alone, and the counts are all that leave.
// The sign-in client is the quiet one, so a request that cannot be made is
// not written to the console whole by the library either.

import type { Env, MemberRow } from '../../types'
import { isSendableAddress, normalizeAddress, SITE_DOMAIN } from '../../../domain/mail/address'
import { PAST_MEMBER_NAME, type PastMemberCounts } from '../../../domain/members/pastMember'
import { MEMBER_ADDRESS } from '../mail/lists'
import { getSupabaseAdmin } from '../supabase'
import { isValidUscfId } from '../uscf'
import { storedNameFromLine, storedNameFromParts, validateFullName, withNameParts, type StoredName } from './members'

/** Counts with nothing in them yet. */
export function noCounts(): PastMemberCounts {
  return { added: 0, already: 0, signInOnly: 0, doNotSend: 0, notAddress: 0, failed: 0 }
}

/** True for an address at the site's own domain or under it, where no mailbox exists. */
function atSiteDomain(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1)
  return domain === SITE_DOMAIN || domain.endsWith(`.${SITE_DOMAIN}`)
}

/** The longest address the sign-in service takes. */
const ADDRESS_MAX = 254

/**
 * A plain address in ASCII as the sign-in service takes one: a local part of letters, digits and the marks an address
 * may hold, an @, and a domain of names of letters, digits and hyphens with a top-level name of letters.
 */
const PLAIN_ADDRESS = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/

/**
 * A piece as a spreadsheet or a mail program writes an address around it: quotes, angle brackets or parentheses on
 * either side, a comma or semicolon left at its end, and a leading "mailto:", each taken off.
 */
function unwrap(piece: string): string {
  let value = normalizeAddress(piece)
  for (;;) {
    const next = value.replace(/^mailto:/, '').replace(/^["'<([]+/, '').replace(/["'>)\],;]+$/, '').trim()
    if (next === value) return value
    value = next
  }
}

/**
 * The pieces as addresses: each unwrapped and normalised, kept only when it is sendable, a plain address the sign-in
 * service takes, at most 254 characters, and not at the site's own domain, and kept once, as its first time.
 * Everything else is counted as not an address, a repeat once.
 */
export function addressesOf(pieces: readonly string[]): { addresses: string[]; notAddress: number } {
  const seen = new Set<string>()
  const addresses: string[] = []
  let notAddress = 0
  for (const piece of pieces) {
    const address = unwrap(piece)
    if (address.length > ADDRESS_MAX || !isSendableAddress(address) || !PLAIN_ADDRESS.test(address) || atSiteDomain(address)) {
      notAddress += 1
      continue
    }
    if (seen.has(address)) continue
    seen.add(address)
    addresses.push(address)
  }
  return { addresses, notAddress }
}

/** The addresses given that are on a member row, read in one statement with the newsletter's own spelling of a member's address. */
async function onAnAccount(db: D1Database, addresses: readonly string[]): Promise<Set<string>> {
  if (addresses.length === 0) return new Set()
  const { results } = await db
    .prepare(`SELECT DISTINCT ${MEMBER_ADDRESS} AS address FROM members m WHERE ${MEMBER_ADDRESS} IN (${addresses.map(() => '?').join(', ')})`)
    .bind(...addresses)
    .all<{ address: string }>()
  return new Set((results ?? []).map((r) => r.address))
}

/** The addresses given that are on the do-not-send list, which keeps each address trimmed and lowercased. */
async function onDoNotSend(db: D1Database, addresses: readonly string[]): Promise<Set<string>> {
  if (addresses.length === 0) return new Set()
  const { results } = await db
    .prepare(`SELECT address FROM mail_do_not_send WHERE address IN (${addresses.map(() => '?').join(', ')})`)
    .bind(...addresses)
    .all<{ address: string }>()
  return new Set((results ?? []).map((r) => r.address))
}

/** An error's code for the log, never its words, which may quote the address. */
function codeOf(error: unknown): string {
  if (error && typeof error === 'object') {
    const { code, status } = error as { code?: unknown; status?: unknown }
    if (typeof code === 'string' && code) return code
    if (typeof status === 'number') return `status ${status}`
  }
  return 'unknown'
}

/** True when the sign-in service says the address is already a sign-in user. */
function alreadyRegistered(error: { code?: string; message?: string }): boolean {
  if (error.code === 'email_exists' || error.code === 'user_already_exists') return true
  return /already (been )?registered/i.test(error.message ?? '')
}

type Made = { kind: 'made'; id: string } | { kind: 'exists' } | { kind: 'refused' } | { kind: 'failed' }

/** True when the sign-in service refuses the address itself, which a rerun would meet again: not an address to it. */
function addressRefused(error: { code?: string; status?: number }): boolean {
  return error.code === 'email_address_invalid' || error.code === 'validation_failed'
}

/**
 * Makes the sign-in user: confirmed, so nobody can sign in until the address's owner sets a password from a reset
 * link sent to it; no password; and no invite or confirmation email, which createUser never sends.
 */
async function makeSignIn(env: Env, address: string): Promise<Made> {
  try {
    const { data, error } = await getSupabaseAdmin(env, { quiet: true }).auth.admin.createUser({
      email: address,
      email_confirm: true,
      user_metadata: { full_name: PAST_MEMBER_NAME, role: 'member', club_id: null },
    })
    if (error) {
      if (alreadyRegistered(error)) return { kind: 'exists' }
      if (addressRefused(error)) return { kind: 'refused' }
      console.warn(`Add past members: a sign-in user could not be made (${codeOf(error)})`)
      return { kind: 'failed' }
    }
    if (!data.user?.id) {
      console.warn('Add past members: the sign-in service answered with no user')
      return { kind: 'failed' }
    }
    return { kind: 'made', id: data.user.id }
  } catch (err) {
    console.warn(`Add past members: a sign-in user could not be made (${codeOf(err)})`)
    return { kind: 'failed' }
  }
}

/** What a found sign-in user's own record gives its new row: the name and US Chess ID the person signed up with. */
interface Given {
  name: StoredName
  uscfId: string | null
}

type Found = { kind: 'found'; id: string; given: Given } | { kind: 'none' } | { kind: 'failed' }

/**
 * The name and US Chess ID a sign-in user's own record holds, as its row should start: a name the profile would take
 * and not the placeholder, else the placeholder; an ID only when it is a valid one.
 */
function givenOf(metadata: unknown): Given {
  const meta = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {}
  const line = typeof meta.full_name === 'string' ? meta.full_name.trim() : ''
  const typed = storedNameFromParts(meta.first_name, meta.last_name)
  const name = typed && !validateFullName(typed.fullName) && typed.fullName !== PAST_MEMBER_NAME
    ? typed
    : storedNameFromLine(line && !validateFullName(line) && line !== PAST_MEMBER_NAME ? line : PAST_MEMBER_NAME)
  const uscfId = typeof meta.uscf_id === 'string' && isValidUscfId(meta.uscf_id) ? meta.uscf_id.trim() : null
  return { name, uscfId }
}

/**
 * The id of the sign-in user with this address, read from the admin API's list of users filtered by the address. The
 * filter matches part of an address, so only a user whose address is this one exactly counts; a service that ignores
 * the filter answers its first page, in which the user is then found or not, never mistaken.
 */
async function findSignIn(env: Env, address: string): Promise<Found> {
  try {
    const url = new URL('/auth/v1/admin/users', env.SUPABASE_URL)
    url.searchParams.set('filter', address)
    url.searchParams.set('per_page', '100')
    const response = await fetch(url, {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
    })
    if (!response.ok) {
      console.warn(`Add past members: the sign-in users could not be read (status ${response.status})`)
      return { kind: 'failed' }
    }
    const body = (await response.json()) as { users?: Array<{ id?: unknown; email?: unknown; user_metadata?: unknown }> }
    const user = (body.users ?? []).find((u) => typeof u.email === 'string' && normalizeAddress(u.email) === address)
    return user && typeof user.id === 'string' && user.id ? { kind: 'found', id: user.id, given: givenOf(user.user_metadata) } : { kind: 'none' }
  } catch (err) {
    console.warn(`Add past members: the sign-in users could not be read (${codeOf(err)})`)
    return { kind: 'failed' }
  }
}

/** Removes a sign-in user this run made whose member row could not be written, so none is left without a row. */
async function removeSignIn(env: Env, id: string): Promise<void> {
  try {
    const { error } = await getSupabaseAdmin(env, { quiet: true }).auth.admin.deleteUser(id)
    if (error) console.warn(`Add past members: a sign-in user made in this run could not be removed (${codeOf(error)})`)
  } catch (err) {
    console.warn(`Add past members: a sign-in user made in this run could not be removed (${codeOf(err)})`)
  }
}

/** What a row made here starts with when nothing else is known: the placeholder name and no US Chess ID. */
const PLACEHOLDER: Given = { name: storedNameFromLine(PAST_MEMBER_NAME), uscfId: null }

/** Writes the member row with the sign-in user's id; true when a row was written. */
async function writeRow(db: D1Database, id: string, address: string, given: Given = PLACEHOLDER): Promise<boolean> {
  try {
    const result = await withNameParts(
      () => db
        .prepare(
          `INSERT OR IGNORE INTO members (id, email, full_name, first_name, last_name, name_check, uscf_id, membership_status, membership_expiry, role)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'expired', NULL, 'member')`,
        )
        .bind(id, address, given.name.fullName, given.name.firstName, given.name.lastName, given.name.nameCheck, given.uscfId)
        .run(),
      () => db
        .prepare(
          `INSERT OR IGNORE INTO members (id, email, full_name, uscf_id, membership_status, membership_expiry, role)
           VALUES (?, ?, ?, ?, 'expired', NULL, 'member')`,
        )
        .bind(id, address, given.name.fullName, given.uscfId)
        .run(),
    )
    return (result.meta?.changes ?? 0) === 1
  } catch (err) {
    console.warn(`Add past members: a member row could not be written (${codeOf(err)})`)
    return false
  }
}

/**
 * One request's addresses, counted. An address already on an account, on the do-not-send list or not an address
 * makes no call. Each other address, one at a time, gets a sign-in user and a row with the same id. A sign-in user
 * that already exists with no member row is found and given its row, the same as an import's, so a run stopped between
 * the two is finished by the next. The first failure of the sign-in service stops the rest of the request: the counts
 * so far are answered and the run can be sent again.
 */
export async function addPastMembers(env: Env, pieces: readonly string[]): Promise<PastMemberCounts> {
  const counts = noCounts()
  const { addresses, notAddress } = addressesOf(pieces)
  counts.notAddress = notAddress

  const known = await onAnAccount(env.DB, addresses)
  const fresh = addresses.filter((a) => !known.has(a))
  counts.already += addresses.length - fresh.length
  const dead = await onDoNotSend(env.DB, fresh)
  counts.doNotSend += dead.size
  const left = fresh.filter((a) => !dead.has(a))

  for (const address of left) {
    try {
      if (!(await addOne(env, address, counts))) break
    } catch (err) {
      // A read that throws part way: the counts so far still go to the activity line, and the run can be sent again.
      console.warn(`Add past members: an address could not be finished (${codeOf(err)})`)
      counts.failed += 1
      break
    }
  }
  return counts
}

/** One address with no account, counted; false when the rest of the request must stop. */
async function addOne(env: Env, address: string, counts: PastMemberCounts): Promise<boolean> {
  const made = await makeSignIn(env, address)
  if (made.kind === 'failed') {
    counts.failed += 1
    return false
  }
  if (made.kind === 'refused') {
    counts.notAddress += 1
    return true
  }
  if (made.kind === 'made') {
    if (await writeRow(env.DB, made.id, address)) {
      counts.added += 1
      return true
    }
    // Another run wrote this address's row with this very user between this run's read and its write: the account is
    // whole, and its sign-in must stay. When the row cannot be read, the insert may have been written with its answer
    // lost, so the sign-in user is kept and the request stops: a rerun finds the row, or finds the sign-in user and
    // gives it its row. Only a row read cleanly as not there removes the sign-in user.
    const holds = await rowHolds(env.DB, made.id, address)
    if (holds === 'yes') {
      counts.already += 1
      return true
    }
    if (holds === 'unknown') {
      counts.failed += 1
      return false
    }
    await removeSignIn(env, made.id)
    counts.failed += 1
    return false
  }
  // A sign-in user with this address and no member row: a run stopped between the two, or a person who signed up
  // and never opened a page. It is found and given its row, with the name and US Chess ID the person signed up with
  // when its record holds them; its sign-in is never removed here.
  const found = await findSignIn(env, address)
  if (found.kind === 'failed') {
    counts.failed += 1
    return false
  }
  if (found.kind === 'none') {
    counts.signInOnly += 1
    return true
  }
  if (await writeRow(env.DB, found.id, address, found.given)) {
    counts.added += 1
    return true
  }
  // A row with that id already: the account exists.
  if (await rowExists(env.DB, found.id)) {
    counts.already += 1
    return true
  }
  counts.failed += 1
  return false
}

/**
 * Whether the member row with this id holds this address, spelled as the newsletter spells a member's: 'yes', 'no',
 * or 'unknown' when the read fails, which is never taken for either.
 */
async function rowHolds(db: D1Database, id: string, address: string): Promise<'yes' | 'no' | 'unknown'> {
  try {
    const row = await db.prepare(`SELECT m.id FROM members m WHERE m.id = ? AND ${MEMBER_ADDRESS} = ?`).bind(id, address).first<Pick<MemberRow, 'id'>>()
    return row !== null ? 'yes' : 'no'
  } catch (err) {
    console.warn(`Add past members: a member row could not be read (${codeOf(err)})`)
    return 'unknown'
  }
}

/** True when a member row has this id. */
async function rowExists(db: D1Database, id: string): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM members WHERE id = ?').bind(id).first<Pick<MemberRow, 'id'>>()
  return row !== null
}

/** The id of a run's one activity line: the admin's id and the run's, so two admins' runs never share a line. */
export function importLineId(actorId: string, runId: string): string {
  return `aud-import-${actorId}-${runId}`
}

/** What the activity page shows in the line's target column, in place of a member: no address, ever. */
export const IMPORT_LINE_LABEL = 'Past members'

/**
 * Adds one request's counts to its run's one line in the activity log, made at the run's first request. The line's id
 * comes from the admin's id and the run's id, so the totals are the server's own, a run is one line however many
 * requests it took, and no admin's run adds to another's line. Never throws, as recordAdminAction never does.
 */
export async function recordImportCounts(db: D1Database, actor: MemberRow, runId: string, counts: PastMemberCounts): Promise<void> {
  const sum = (key: keyof PastMemberCounts) =>
    `'$.${key}', coalesce(json_extract(admin_audit_log.detail, '$.${key}'), 0) + json_extract(excluded.detail, '$.${key}')`
  try {
    await db
      .prepare(
        `INSERT INTO admin_audit_log (id, actor_id, actor_email, action, target_member_id, target_label, detail)
         VALUES (?, ?, ?, 'members_import', NULL, ?, ?)
         ON CONFLICT(id) DO UPDATE SET detail = json_set(admin_audit_log.detail,
           ${(Object.keys(counts) as Array<keyof PastMemberCounts>).map(sum).join(',\n           ')})`,
      )
      .bind(importLineId(actor.id, runId), actor.id, actor.email, IMPORT_LINE_LABEL, JSON.stringify(counts))
      .run()
  } catch (err) {
    console.warn(`admin audit write failed (members_import): ${codeOf(err)}`)
  }
}
