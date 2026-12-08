// domain/mail/sameNameHints.ts
//
// How the letter pickers' member search (GET /api/admin/mail/people-search) tells apart members who share one name:
// each gets a hint, the start of their own email address, lowercased, up to and including the first character where it
// differs from every other address in that same-name group, then "•••". So pat.lee@example.com and pat.l2@example.org
// read "pat.le•••" and "pat.l2•••". With three or more, each takes the shortest start no other address in the group
// shares: one character past the longest start it shares with any of them.
//
// A hint never shows the @ or anything after it: it stops at the end of the part before the @, however far the
// addresses agree. So two addresses that differ only after the @, or where one is the start of another, can get the
// same hint; the search would rather tell them apart less than hand over a whole address. Members of one name who share
// one address get SAME_EMAIL_HINT, words with no part of the address at all. Pure: no database, no clock.

/** The mark after a hint, so it reads as the start of an address, never the whole of one. */
export const HINT_MORE = '•••'

/** The hint of a member whose name and address another member shares: no part of the address. */
export const SAME_EMAIL_HINT = 'Same email as another member'

/** How many characters two texts share from their start. */
function sharedStart(a: string, b: string): number {
  const most = Math.min(a.length, b.length)
  let at = 0
  while (at < most && a[at] === b[at]) at++
  return at
}

/** The most of an address a hint may show: the part before the @, or, with no @, all but its last character. */
function most(email: string): number {
  const at = email.indexOf('@')
  return at >= 0 ? at : Math.max(0, email.length - 1)
}

/** The address as the hints compare it: trimmed, lowercased. */
export const hintKey = (email: string): string => email.trim().toLowerCase()

/**
 * One hint for each address of a same-name group, in the order given. A group of one, or none, needs no hint: the
 * caller gives hints only to names two or more findable members share. An address given twice gets SAME_EMAIL_HINT,
 * though the search gives this only addresses that differ (people-search.ts groups a name's members by address first).
 * An address with nothing before its @ gets null: no hint.
 */
export function sameNameHints(emails: readonly string[]): Array<string | null> {
  const lower = emails.map(hintKey)
  return lower.map((email, at) => {
    let longest = 0
    for (const [other, address] of lower.entries()) {
      if (other === at) continue
      if (address === email) return SAME_EMAIL_HINT
      longest = Math.max(longest, sharedStart(email, address))
    }
    // One character past the longest shared start, at least one, and never past the part before the @.
    const length = Math.min(Math.max(1, longest + 1), most(email))
    return length > 0 ? `${email.slice(0, length)}${HINT_MORE}` : null
  })
}
