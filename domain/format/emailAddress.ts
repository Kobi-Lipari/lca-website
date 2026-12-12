// domain/format/emailAddress.ts
// The one shape the site accepts as an email address: something, an "@",
// something, a dot, something, with no spaces and no second "@". The admin
// mail pages, the club editor, the event form and the server checks behind
// them all test against this, so an address the page lets through is one the
// server keeps. Pure code shared by the site (`@domain/format/emailAddress`),
// the server functions and the workers (relative imports). No database, DOM,
// Workers types or React.

/** A whole email address and nothing else. Carries no flags, so `test` keeps no state between calls. */
export const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Whether the text is one whole email address, as written (nothing trimmed or lowered). */
export function isEmailAddress(text: string): boolean {
  return EMAIL_ADDRESS.test(text)
}
