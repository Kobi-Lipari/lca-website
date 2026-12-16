// domain/scanner/shareSlug.ts
//
// The last part of a shared game's address, /g/<slug> (WS15): 16 characters
// drawn at random with crypto.getRandomValues, so a link cannot be guessed
// from another, and with no names in it. A game gets a new slug each time
// its owner turns Anyone with the link on.
//
// The 32 characters are the lower-case letters and digits without l, o, 0
// and 1, which read alike. 32 divides 256, so taking each byte's low five
// bits favours no character: 16 of them carry 80 bits.

export const SHARE_SLUG_LENGTH = 16

export const SHARE_SLUG_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'

/** A share slug as newShareSlug makes one; anything else is never looked up. */
export const SHARE_SLUG_PATTERN = /^[a-km-np-z2-9]{16}$/

/** A fresh share slug. `random` is crypto.getRandomValues unless a test gives its own bytes. */
export function newShareSlug(
  random: (bytes: Uint8Array<ArrayBuffer>) => ArrayLike<number> = (bytes) => crypto.getRandomValues(bytes),
): string {
  const bytes = random(new Uint8Array(SHARE_SLUG_LENGTH))
  let slug = ''
  for (let i = 0; i < SHARE_SLUG_LENGTH; i++) slug += SHARE_SLUG_ALPHABET[bytes[i] & 31]
  return slug
}
