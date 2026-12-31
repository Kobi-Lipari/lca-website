// domain/mail/signInLinks.ts
//
// The one-time links in the emails about signing in ("Reset your password", "Your sign-in link", "Confirm your email") are
// personal to the person they were sent to, so the mail archive keeps the message and not the link. cutSignInLinks takes
// each one out of a piece of text and leaves a short note where it was; the rest of the text is left as it is. It is used
// on what the archive stores, on what it shows, and on the files it hands out (functions/utils/mail/archiveLinks.ts).
// Pure functions; this file imports nothing.

/** What stands in the text where a link was. */
export const LINK_REMOVED = '[sign-in link removed]'
/** What stands where a one-time code was, in a message that also had a link. */
export const CODE_REMOVED = '[code removed]'

/**
 * The parts of a web address that only a one-time link has, lowercase. The list's words search uses them too, so a message
 * filed before links were taken out is searched only up to the first one (functions/utils/mail/archiveReads.ts).
 */
export const LINK_MARKS = ['/auth/v1/verify', '%2fauth%2fv1%2fverify', 'token_hash', 'access_token', 'refresh_token', 'confirmation_token', 'recovery_token'] as const

/** A run of text with no white space, quote or angle bracket in it: a web address is always inside one. */
const RUN = /[^\s<>"'`]+/g
/** The cheap test made first: nothing without one of these words is looked at further. */
const MAYBE = /verify|token|code/i

/** An address with its escapes read, as many times over as a link inside another link needs. */
function plainForms(run: string): string[] {
  const forms: string[] = []
  let text = run.replace(/\\\//g, '/').replace(/&(?:amp|#38|#x26);/gi, '&').replace(/&(?:#47|#x2f|sol);/gi, '/').replace(/&(?:#61|#x3d|equals);/gi, '=')
  for (let i = 0; i < 4; i += 1) {
    forms.push(text)
    const next = text.replace(/%([0-7][0-9a-f])/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    if (next === text) break
    text = next
  }
  return forms
}

/** Whether a run of text holds a one-time link of the sign-in service or of the site's own sign-in pages. */
function isSignInLink(run: string): boolean {
  if (!MAYBE.test(run)) return false
  return plainForms(run).some((url) =>
    /\/auth\/v1\/verify\b/i.test(url)
    || /[?&#;](?:token_hash|access_token|refresh_token|confirmation_token|recovery_token)=/i.test(url)
    || (/[?&#;]token=/i.test(url) && /[?&#;]type=(?:recovery|magiclink|signup|invite|email|email_change|reauthentication)\b/i.test(url))
    || /louisianachess\.org\/[^?#]*\?(?:[^#]*[&;])?code=/i.test(url))
}

/** Whether a text holds any such link. */
export function hasSignInLink(text: string): boolean {
  if (!MAYBE.test(text)) return false
  return (text.match(RUN) ?? []).some(isSignInLink)
}

/**
 * The text with each one-time link, and in a text that had one each one-time code, taken out. The same text, unchanged,
 * when it has none. Works on plain text and on HTML: a link that is a tag's address becomes "#", so the words of the
 * button stay and it leads nowhere.
 */
export function cutSignInLinks(text: string): string {
  if (!hasSignInLink(text)) return text
  const cut = text.replace(RUN, (run, at: number) => {
    if (!isSignInLink(run)) return run
    // The link starts at its "http", or, for one written without it (another may be inside it), at its first letter. What is
    // before it, and closing marks after it, stay.
    const http = run.search(/https?(?::|%3a)/i)
    const start = http >= 0 && !/[/?]/.test(run.slice(0, http)) ? http : Math.max(0, run.search(/[a-z0-9]/i))
    const end = /[).,;:!?\]]*$/.exec(run)!.index
    const inTag = /=\s*["']?$/.test(text.slice(Math.max(0, at - 4), at) + run.slice(0, start))
    return `${run.slice(0, start)}${inTag ? '#' : LINK_REMOVED}${run.slice(Math.max(start, end))}`
  })
  return cut.replace(/(\bcode\b[^\d]{0,120}?)(?<![#\d\w])\d{6,8}(?![\d\w])/gi, `$1${CODE_REMOVED}`)
}
