// src/lib/leaveGuard.ts
//
// A question a page may ask before a control that is not a link takes the
// person away from it, as Log out does. A link the page catches itself; Log
// out is a button whose sign-out and move to the home page would otherwise go
// with no question. One page at a time holds the question: today the
// newsletter's own page, while its letter has words not yet saved. With none
// held, every control goes as before.

/** Asks the person, and says whether they chose to leave. */
type LeaveQuestion = () => boolean

let held: LeaveQuestion | null = null

/**
 * Holds the page's question until the returned function lets it go. A question held later takes the place of one held
 * before, and letting go of a question that has been replaced leaves the newer one in place.
 */
export function holdLeaveQuestion(question: LeaveQuestion): () => void {
  held = question
  return () => {
    if (held === question) held = null
  }
}

/** Whether the person may leave the page now: true with no question held, else the held question's answer. */
export function mayLeavePage(): boolean {
  return held ? held() : true
}
