// domain/mail/letterLink.ts
//
// The one rule for what a letter's link may be, as the letter cleaner
// (functions/utils/mail/letterClean.ts) keeps it. Moved here from
// src/areas/admin/newsletter/letterRules.ts, which re-exports it, so the
// Newsletter page's editor and the announcement draft editor of
// src/components/announce (WS16 part 3, change F) read the same rule. Pure,
// with no import.

/**
 * A link's address as the letter will keep it, trimmed, or null when the cleaner would drop the link and keep only its
 * words. The cleaner reads the address as the editor writes it into the letter, an ampersand as &amp;, and keeps it
 * when it starts with https://, http:// or mailto: in any capitals and holds no quote mark, angle bracket, backtick,
 * space or control character. An ampersand typed here is fine: the editor writes it as the one reference the cleaner
 * keeps.
 */
export function keepableAddress(raw: string): string | null {
  const address = raw.trim()
  if (!/^(?:https?:\/\/|mailto:)[^"'<>`\s]*$/i.test(address)) return null
  for (let i = 0; i < address.length; i += 1) {
    const code = address.charCodeAt(i)
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return null
  }
  return address
}
