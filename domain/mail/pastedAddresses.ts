// domain/mail/pastedAddresses.ts
//
// Reads email addresses out of text a person typed or pasted. A list copied
// from a mail program often comes as "Dana Fixture <dana@example.org>;" or
// "dana@example.org," so each piece is tidied before it is tested: a
// "mailto:" in front, the angle brackets, quotes and parentheses around it and
// a comma, semicolon, colon or full stop after it are taken off. The names in
// front of bracketed addresses are not addresses and are not reported as
// mistakes. Read by the newsletter's "Extra addresses" box
// (src/areas/admin/newsletter/SendQuestion.tsx), the people picker
// (src/areas/admin/mail/PeoplePicker.tsx) and the server's typedAddresses
// (functions/utils/admin/campaigns.ts), so the page and the server agree.
// Nothing here needs a database, the DOM or React.

import { EMAIL_ADDRESS } from '../format/emailAddress'

/** What separates one piece from the next: spaces, new lines, commas and semicolons. */
const BETWEEN = /[\s,;]+/

/** One piece with its wrapping taken off and its letters lowercased; it may still be no address. */
export function tidyAddress(piece: string): string {
  return piece
    .trim()
    .replace(/^mailto:/i, '')
    .replace(/^[<("'[]+/, '')
    .replace(/[>)"'\].,;:]+$/, '')
    .toLowerCase()
}

export interface PastedAddresses {
  /** The addresses found, tidied and lowercased, once each, in the order written. */
  addresses: string[]
  /** The pieces that are no address, once each, as written (lowercased). Names beside bracketed addresses are not here. */
  leftOut: string[]
}

/** The addresses in a typed or pasted text, and the pieces that are not addresses. */
export function pastedAddresses(text: string): PastedAddresses {
  const pieces = text.split(BETWEEN).filter(Boolean)
  // "Name <address>": once any piece is a bracketed address, words with no @ are taken as names.
  const named = pieces.some((piece) => piece.startsWith('<') && piece.includes('@'))
  const addresses = new Set<string>()
  const leftOut = new Set<string>()
  for (const piece of pieces) {
    const tidy = tidyAddress(piece)
    if (EMAIL_ADDRESS.test(tidy)) addresses.add(tidy)
    else if (tidy !== '' && (piece.includes('@') || !named)) leftOut.add(piece.toLowerCase())
  }
  return { addresses: [...addresses], leftOut: [...leftOut] }
}
