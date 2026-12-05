// domain/mail/sameNameHints.ts
//
// How the letter pickers' member search (GET /api/admin/mail/people-search) tells apart members who share one name:
// each gets a hint, the start of their own email address, lowercased, up to and including the first character where it
// differs from every other address in that same-name group, then "•••". So pat.lee@example.com and pat.l2@example.org
// read "pat.le•••" and "pat.l2•••". With three or more, each takes the shortest start no other address in the group
// shares: one character past the longest start it shares with any of them. Always at least one character. Where one
// address is the start of another, nothing shorter tells it apart, so the whole shorter address is given, then "•••".
// Pure: no database, no clock.

/** The mark after a hint, so it reads as the start of an address, never the whole of one. */
export const HINT_MORE = '•••'

/** How many characters two texts share from their start. */
function sharedStart(a: string, b: string): number {
  const most = Math.min(a.length, b.length)
  let at = 0
  while (at < most && a[at] === b[at]) at++
  return at
}

/**
 * One hint for each address of a same-name group, in the order given. A group of one, or none, needs no hint: the
 * caller gives hints only to names two or more findable members share.
 */
export function sameNameHints(emails: readonly string[]): string[] {
  const lower = emails.map((email) => email.trim().toLowerCase())
  return lower.map((email, at) => {
    let longest = 0
    for (const [other, address] of lower.entries()) {
      if (other !== at) longest = Math.max(longest, sharedStart(email, address))
    }
    // One character past the longest shared start, at least one, and never past the address's own end.
    // An address that is the start of another is kept whole: that is rare, and only admins and mail senders see this list.
    const length = Math.min(email.length, longest + 1)
    return `${email.slice(0, Math.max(1, length))}${HINT_MORE}`
  })
}
