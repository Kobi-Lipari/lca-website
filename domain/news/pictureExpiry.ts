// domain/news/pictureExpiry.ts
//
// Facebook and Instagram picture addresses carry the time they stop working: "oe=" followed by a hexadecimal count
// of seconds. After that time the picture's own server answers 403, so asking for it only fills the page's console
// with errors. A saved copy of the feed can hold addresses already past that time; they are taken out before the
// page ever asks for them.

/** The time an address stops working, in milliseconds, or null when it says nothing. */
export function pictureExpiresAt(url: string): number | null {
  try {
    const u = new URL(url)
    if (!/(^|\.)(fbcdn\.net|cdninstagram\.com)$/i.test(u.hostname)) return null
    const oe = u.searchParams.get('oe')
    if (!oe || !/^[0-9a-f]{6,10}$/i.test(oe)) return null
    return parseInt(oe, 16) * 1000
  } catch {
    return null
  }
}

/** Whether a picture's address is known to have stopped working. An address that says nothing is not. */
export function pictureExpired(url: string, now: number = Date.now()): boolean {
  const at = pictureExpiresAt(url)
  return at !== null && at <= now
}
