// domain/members/pastMember.ts
//
// The name an account made ahead by Admin's "Add past members" carries until
// the person gives their own (decision 103). Read by the server, which writes
// it and refuses it as a person's own name, and by the pages, which send such
// a person to "Finish your profile" and count such accounts in Admin. It
// imports nothing, so either side can read it.
//
// No column marks such an account: the name is the mark, and it stops being
// one the moment a real name is saved.

/** The placeholder name of an account made ahead and not yet claimed. Between 1 and 100 characters, as validateFullName asks. */
export const PAST_MEMBER_NAME = 'Past member (name to be added)'

/** True when the member still carries the placeholder name, so their profile asks for a name. */
export function needsProfile(member: { full_name: string } | null | undefined): boolean {
  return member != null && member.full_name === PAST_MEMBER_NAME
}

/**
 * What the server answers, with 403 and `finishProfile: true`, to an entry or a notice asked for by an account that
 * still carries the placeholder name. Read by the pages too, which know the refusal by its 403 and these words, since
 * the shared request helper keeps only an answer's words.
 */
export const FINISH_PROFILE_FIRST = 'Finish your profile first: add your name, then try again.'

/** The most addresses one request of "Add past members" takes; the page sends a longer list in turn, this many at a time. */
export const PAST_MEMBERS_PER_REQUEST = 25

/** The most pieces one run of "Add past members" takes; more is refused on the page before anything is sent. */
export const PAST_MEMBERS_PER_RUN = 2000

/** The longest piece of text the server reads as a possible address. */
export const PAST_MEMBER_ADDRESS_MAX = 320

/**
 * What one request of "Add past members" counts, in the order the page says them: accounts made; addresses already on
 * an account; addresses with a sign-in but no account whose account could not be found to finish; addresses on the
 * do-not-send list, which get no account; pieces that are not an address; and addresses that could not be added.
 */
export const PAST_MEMBER_COUNTS = ['added', 'already', 'signInOnly', 'doNotSend', 'notAddress', 'failed'] as const

/** One of those counts. */
export type PastMemberCount = (typeof PAST_MEMBER_COUNTS)[number]

/** The counts of one request, or of a whole run summed. */
export type PastMemberCounts = Record<PastMemberCount, number>
