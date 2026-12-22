// domain/admin/needsAttentionMail.ts
//
// The morning email about Needs attention: who gets it, what it may say and how its recipients are kept. No imports, so the
// site, the endpoint and the scheduled-jobs worker all read the same rules.
//
// Every LCA admin gets it, always; that is not stored and cannot be taken away. An LCA admin may add more people, by role (the
// two roles that can see Admin, LCA Officer and LCA Observer), by board seat (whoever holds the seat now) and by picking a member
// account. The extras are kept in one row of site_settings (RECIPIENTS_KEY), as JSON; the day of the last send in another
// (LAST_SENT_KEY), so a rerun of the worker sends nothing twice.

/** The site_settings row that holds the extra recipients. Not under "setting.", which the Site settings page owns. */
export const RECIPIENTS_KEY = 'notice.needs_attention.recipients'

/** The site_settings row that holds the day (YYYY-MM-DD, UTC) the email last went out. */
export const LAST_SENT_KEY = 'notice.needs_attention.last_sent'

/** The roles that can be added: the two that see Admin, view only. An LCA admin is always a recipient and is never listed. */
export const EXTRA_ROLES = ['lca_officer', 'lca_observer'] as const
export type ExtraRole = (typeof EXTRA_ROLES)[number]

export const EXTRA_ROLE_WORDS: Record<ExtraRole, string> = {
  lca_officer: 'LCA Officers',
  lca_observer: 'LCA Observers',
}

/** The most extras of each kind, so one email never goes to a crowd. */
export const MAX_SEATS = 20
export const MAX_MEMBERS = 30

/** The extras: roles, board seats by their slug, and member accounts by id. */
export interface NeedsAttentionRecipients {
  roles: ExtraRole[]
  seats: string[]
  members: string[]
}

export const NO_EXTRAS: NeedsAttentionRecipients = { roles: [], seats: [], members: [] }

const isExtraRole = (v: unknown): v is ExtraRole => typeof v === 'string' && (EXTRA_ROLES as readonly string[]).includes(v)

/** The distinct, non-empty strings of a list, in order. */
function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const out: string[] = []
  for (const v of value) if (typeof v === 'string' && v.trim() !== '' && !out.includes(v.trim())) out.push(v.trim())
  return out
}

/** What a stored row holds, read leniently: anything that is not a recipient is left out, and no row at all means no extras. */
export function parseRecipients(raw: string | null | undefined): NeedsAttentionRecipients {
  if (!raw) return { roles: [], seats: [], members: [] }
  try {
    const parsed = JSON.parse(raw) as { roles?: unknown; seats?: unknown; members?: unknown }
    return {
      roles: [...new Set(strings(parsed.roles).filter(isExtraRole))],
      seats: strings(parsed.seats).slice(0, MAX_SEATS),
      members: strings(parsed.members).slice(0, MAX_MEMBERS),
    }
  } catch {
    return { roles: [], seats: [], members: [] }
  }
}

export const ADD_LCA_ADMIN_WORDS = 'LCA admins always get this email. Choose someone else to add.'
export const TOO_MANY_SEATS_WORDS = `Choose at most ${MAX_SEATS} board seats.`
export const TOO_MANY_MEMBERS_WORDS = `Choose at most ${MAX_MEMBERS} people.`
export const UNKNOWN_ROLE_WORDS = 'Only LCA Officers and LCA Observers can be added by role.'

/** A change asked for, read strictly: an error in words, or the extras. */
export function cleanRecipients(input: unknown): { value: NeedsAttentionRecipients; error: null } | { value: null; error: string } {
  const body = (input && typeof input === 'object' ? input : {}) as { roles?: unknown; seats?: unknown; members?: unknown }
  const roles = strings(body.roles)
  if (roles.includes('lca_admin')) return { value: null, error: ADD_LCA_ADMIN_WORDS }
  if (!roles.every(isExtraRole)) return { value: null, error: UNKNOWN_ROLE_WORDS }
  const seats = strings(body.seats)
  if (seats.length > MAX_SEATS) return { value: null, error: TOO_MANY_SEATS_WORDS }
  const members = strings(body.members)
  if (members.length > MAX_MEMBERS) return { value: null, error: TOO_MANY_MEMBERS_WORDS }
  return { value: { roles: roles as ExtraRole[], seats, members }, error: null }
}

/** The queue's sources whose title is safe to put in an email: a club, an event, a job or a letter the association named itself. */
export const MAIL_TITLE_KINDS = ['automation_failure', 'email_failure', 'approval', 'club_report', 'rep_request'] as const

/** How many of the oldest items the email lists. */
export const MAX_ITEMS_LISTED = 5

/** The most addresses one morning's email goes to. */
export const MAX_RECIPIENT_ADDRESSES = 60
