// domain/membership/memberDelete.ts
//
// What the admin's member delete (DELETE /api/admin/members/[id]) answers
// when something stands in the way, and what the page sends back with the
// admin's choices (decision 95). The server builds MemberDeleteBlockers from
// one read; the page draws it as the dialog. Both read the words here, so
// the server's refusals and the page's lines never drift apart.

/** A list of named rows: up to MEMBER_DELETE_NAMED of them, and how many there are in all. */
export interface NamedRows<T> {
  count: number
  items: T[]
}

/** At most this many rows of each kind are named; the page says how many more there are. */
export const MEMBER_DELETE_NAMED = 20

/** An event the member made, with what a choice needs: whether it may be deleted, and who directs it. */
export interface BlockerEvent {
  id: string
  name: string
  date: string
  /** No entries and no games, so it may be deleted. */
  empty: boolean
  /** The event's directors, other than the member, any of whom may be given it. */
  directors: Array<{ id: string; fullName: string }>
}

/** The member's own counts that go, or that keep the row with the name emptied, with no choice. */
export interface MemberDeleteCounts {
  /** Removed with the member. */
  ownTickets: number
  ratingHistory: number
  scanUsage: number
  reminders: number
  directing: number
  clubOfficer: number
  boardSeats: number
  campaignRecipients: number
  repRequests: number
  checkMarks: number
  /** Kept, with the member's name emptied. */
  repliesKept: number
  namesCleared: number
  logLinesAbout: number
}

export interface MemberDeleteBlockers {
  member: { id: string; fullName: string; role: string }
  /** Games played. Any game refuses the delete; turning the account off is offered instead. */
  games: NamedRows<{ id: string; name: string; date: string; games: number }>
  /** Open checkouts, begun in the last three days. Any one refuses the delete, with no choice. */
  pendingPayments: number
  /** Events the member made: each is given to someone or deleted. */
  events: NamedRows<BlockerEvent>
  /** LCA admins other than the member, any of whom may be given an event. */
  owners: Array<{ id: string; fullName: string }>
  /** Child accounts: each needs a new guardian. */
  children: NamedRows<{ id: string; fullName: string }>
  /** Activity log lines the member wrote: kept, with their name. */
  logLines: NamedRows<{ id: string; action: string; date: string; words: string | null }>
  /** Completed and failed payments, and checkouts started and left: kept as records, with their name. */
  payments: { completed: number; failed: number; unfinished: number }
  /** Entries in events: removed. */
  registrations: NamedRows<{ id: string; name: string; date: string }>
  /** Paid entries in events still to come, among those removed: the admin says a refund may be owed. */
  paidUpcoming: NamedRows<{ id: string; name: string; date: string; amount: number | null }>
  counts: MemberDeleteCounts
}

/** What happens to one event the member made. */
export type EventChoice = { id: string; action: 'give'; to: string } | { id: string; action: 'delete' }

/** The admin's choices, sent with the fingerprint the list was read with. */
export interface MemberDeleteChoices {
  events?: EventChoice[]
  /** Who gets each event the list did not name (more than MEMBER_DELETE_NAMED); left out, the admin deleting. */
  rest?: string
  children?: Array<{ id: string; guardian: string }>
  /** The admin says a refund may be owed for each paid entry in an event still to come. */
  refundsNoted?: true
}

/** The body of a second DELETE: the choices, or "Turn off their account instead". */
export type MemberDeleteRequest =
  | { fingerprint: string; choices: MemberDeleteChoices }
  | { fingerprint: string; turnOff: true }

/** A 409 that holds the list: the page draws it as the dialog. */
export interface MemberDeleteRefusal {
  error: string
  blockers?: MemberDeleteBlockers
  fingerprint?: string
}

/** A delete or a turn off that went through. */
export interface MemberDeleteDone {
  success: true
  authDeleted: boolean
  turnedOff?: true
}

/** An amount of money in words: "$35", or "$35.50" when it has cents. */
export function dollars(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}

/** Every refusal starts with these words: the server changed nothing. */
export const NOTHING_CHANGED = 'Nothing was changed.'

export const MEMBER_DELETE_WORDS = {
  needsChoice: `${NOTHING_CHANGED} Choose what happens to the records below, then press Delete member.`,
  ownAccount: `${NOTHING_CHANGED} You can't delete your own account. Another LCA admin can.`,
  changed: `${NOTHING_CHANGED} Something about this member changed while the list was open. Check the list again.`,
  gone: `${NOTHING_CHANGED} This account is no longer on the site.`,
  games: `${NOTHING_CHANGED} They have played games, so their account can't be deleted. Turn off their account instead.`,
  pending: `${NOTHING_CHANGED} A payment is still in progress. Try again later.`,
  owner: `${NOTHING_CHANGED} Each event can only go to an LCA admin or one of its directors.`,
  refunds: `${NOTHING_CHANGED} This member has paid entries in events still to come. Say that a refund may be owed, then press Delete member.`,
  notEmpty: `${NOTHING_CHANGED} An event with entries or games can't be deleted. Give it to someone instead.`,
  guardian: `${NOTHING_CHANGED} Choose a new guardian for each child account: another member, not this one.`,
  tooMany: `${NOTHING_CHANGED} This member has too many child accounts to choose for here.`,
  notReady: `${NOTHING_CHANGED} Try again in a few minutes.`,
  otherRecord: `${NOTHING_CHANGED} Another record on the site still points at this account.`,
  failed: `${NOTHING_CHANGED} The delete could not be finished. Try again.`,
  badRequest: `${NOTHING_CHANGED} The request could not be read.`,
  signInKept: 'The member was deleted, but their sign-in could not be removed. If they sign in again, a new empty account is made.',
  turnOffSignInKept: 'Their roles were removed, but their sign-in could not be removed, so they can still sign in, as a member.',
} as const

/** The most child accounts one delete chooses guardians for, each named in the list. */
export const MEMBER_DELETE_MAX_CHILDREN = 100
