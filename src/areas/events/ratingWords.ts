// src/areas/events/ratingWords.ts
//
// A rating system as a feed gives it ("Dual", "Regular", "Quick", "Blitz") in the words a visitor reads: "Dual rated",
// "Regular rated". Text that is not one of those words (such as "US Chess regular") comes back as it was.

const KINDS = /^(dual|regular|quick|blitz)$/i

/** The words for a rating system, or the text unchanged when it is not a bare kind. */
export function ratingWords(system: string): string {
  const text = system.trim()
  if (!KINDS.test(text)) return system
  return `${text.charAt(0).toUpperCase()}${text.slice(1).toLowerCase()} rated`
}
