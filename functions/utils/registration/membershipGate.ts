// functions/utils/registration/membershipGate.ts
//
// The LCA membership an event asks for, enforced where entries are made and paid, while Admin's "Membership with the
// entry" setting (joinAndEnter) is on. The same setting opens the household checkout, which sells the membership in
// the same payment, so a refusal here always has a way forward. With the setting off nothing here refuses anything.
import { needsMembershipAtCheckout, MEMBERSHIP_NEEDED_CODE } from '../../../domain/membership/requirement'
import { jsonResponse } from '../response'
import { settingOn } from '../siteSettings'

/** Whether the setting is on. Off when the settings cannot be read. */
export function joinAndEnterOn(db: D1Database): Promise<boolean> {
  return settingOn(db, 'joinAndEnter')
}

/** The site setting that requires a membership on every event; off when the row is not there. */
export async function membershipRequiredForAll(db: D1Database): Promise<boolean> {
  const row = await db.prepare(`SELECT value FROM site_settings WHERE key = 'membership_required_for_all'`)
    .first<{ value: string }>()
  return row?.value === '1' || row?.value === 'true'
}

/**
 * The refusal when any of these players lacks the membership the event asks for on its date, else null. The players
 * are named, but for the person asking, who is "you".
 */
export async function membershipRefusal(
  db: D1Database,
  event: { date: string; club_id?: string | null; requires_lca_membership?: number | null },
  memberIds: readonly string[],
  askingId: string,
): Promise<Response | null> {
  if (!(await joinAndEnterOn(db))) return null
  const forceAll = await membershipRequiredForAll(db)
  const without: string[] = []
  for (const id of memberIds) {
    const member = await db.prepare('SELECT full_name, membership_status, membership_expiry FROM members WHERE id = ?')
      .bind(id).first<{ full_name: string; membership_status: string | null; membership_expiry: string | null }>()
    if (!member) continue
    const needs = needsMembershipAtCheckout(member, { date: event.date, club_id: event.club_id ?? null, requires_lca_membership: event.requires_lca_membership }, { forceAll })
    if (needs) without.push(id === askingId ? 'you' : member.full_name)
  }
  if (without.length === 0) return null
  const who = without.length === 1 && without[0] === 'you' ? 'You need' : `${without.join(' and ')} ${without.length === 1 ? 'needs' : 'need'}`
  return jsonResponse({
    error: `${who} a current LCA membership to enter this event. Nothing was entered or charged. Add the membership, then the entry can be paid.`,
    code: MEMBERSHIP_NEEDED_CODE,
  }, 409)
}
