// domain/membership/statusEmail.ts
//
// "Am I a member?" without telling anyone who is: the words the page and the
// server share. A visitor types an email address; the screen answers the same
// words every time, whatever the address, and only a member's own mailbox is
// told the answer (first name, tier, status, end date).
//
// Pure: no database, no mail service, no clock.
import { formatDate } from '../format/date'
import { partsOf } from '../members/nameParts'
import { isMembershipTier } from './tiers'

/** What the screen says after every request that was accepted, member or not, limited or not. */
export const STATUS_ASKED_WORDS = 'If that address belongs to a member, we have emailed the answer to it.'
/** The 400 for text that is not an email address. It says nothing of any member. */
export const STATUS_BAD_ADDRESS_WORDS = 'Enter a valid email address.'
/** The 429 when one connection has asked too often: it depends on that connection alone, never on an address. */
export const STATUS_TOO_MANY_WORDS = 'Too many lookups from this connection. Try again in an hour.'

/** How many requests one connection may make in an hour. */
export const STATUS_PER_CONNECTION = 10
/** How many answers one address may be sent in an hour; more are dropped with the same screen answer. */
export const STATUS_PER_ADDRESS = 3
export const STATUS_CONNECTION_ROUTE = 'membership/status-email'
export const STATUS_ADDRESS_ROUTE = 'membership/status-email:address'

export interface StatusMember {
  full_name: string
  first_name?: string | null
  last_name?: string | null
  membership_type: string | null
  membership_status: string | null
  membership_expiry: string | null
}

const TIER_NAMES: Record<string, string> = { adult: 'Adult', scholastic: 'Scholastic', family: 'Family', senior: 'Senior' }

/** The tier in a word, or null when the record holds none the price list knows. */
export function tierName(type: string | null): string | null {
  return type && isMembershipTier(type) ? TIER_NAMES[type] : null
}

/** The status in words, with the end date and its weekday. */
export function statusLine(member: StatusMember, today: string): string {
  const tier = tierName(member.membership_type)
  const end = member.membership_expiry ? formatDate(member.membership_expiry) : ''
  const endWithYear = member.membership_expiry ? formatDate(member.membership_expiry, { year: true }) : ''
  const active = member.membership_status === 'active' && (!member.membership_expiry || member.membership_expiry.slice(0, 10) >= today)
  if (active) return `${tier ? `${tier} membership` : 'Membership'}: active${endWithYear ? `, through ${endWithYear}` : ''}.`
  if (member.membership_status === 'expired' || (member.membership_status === 'active' && end)) {
    return `${tier ? `${tier} membership` : 'Membership'}: ended${endWithYear ? ` ${endWithYear}` : ''}. You can renew on the membership page.`
  }
  return 'There is no LCA membership on this account yet. You can join on the membership page.'
}

export interface StatusEmailContent {
  subject: string
  heading: string
  lines: string[]
}

/** The answer a member's own mailbox is sent: first name, tier, status and end date, and nothing else. */
export function statusEmailContent(member: StatusMember, today: string): StatusEmailContent {
  const first = partsOf({ full_name: member.full_name, first_name: member.first_name ?? null, last_name: member.last_name ?? null }).first
  const greeting = first ? `Hello ${first},` : 'Hello,'
  return {
    subject: 'Your LCA membership',
    heading: 'Your LCA membership',
    lines: [greeting, 'You asked on the Louisiana Chess Association website whether this address belongs to a member. Here is the answer.', statusLine(member, today)],
  }
}
