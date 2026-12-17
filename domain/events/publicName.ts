// domain/events/publicName.ts
//
// What a visitor may be shown of an event's name and place. An event with no
// real name ("", "Untitled Pelicans Chess Tournament", "TBD") is held back
// from the public answers; the people who manage events still see it, with a
// note that it needs a name. A place part that is only a placeholder ("TBD")
// is left out, so "TBD, LA" reads as "LA" and "Sheraton on Canal, TBD" as
// "Sheraton on Canal".

/** "Untitled" or "TBD" as a whole word, in any letter case. */
const PLACEHOLDER_WORD = /(?<![A-Za-z0-9])(untitled|tbd)(?![A-Za-z0-9])/i

/** A place part that stands for "not known yet": TBD, TBA, unknown, N/A, a dash or a question mark. */
const UNKNOWN_PLACE = /^(?:tbd|tba|to be (?:determined|announced|decided)|unknown|n\/a|none|-+|\?+)\.?$/i

/** Whether an event's name is fit to show a visitor: it has text, and "Untitled" and "TBD" are not words in it. */
export function hasPublicName(name: string | null | undefined): boolean {
  const text = (name ?? '').trim()
  return text.length > 0 && !PLACEHOLDER_WORD.test(text)
}

/** The same test, for a row that carries a name. */
export function isPubliclyNamed(event: { name?: string | null }): boolean {
  return hasPublicName(event.name)
}

/** A place part with its placeholder taken out: null when nothing real is left. */
export function knownPlace(part: string | null | undefined): string | null {
  const text = (part ?? '').trim()
  if (!text || UNKNOWN_PLACE.test(text)) return null
  return text
}

/**
 * A free-text location such as "TBD, LA" or "Kenner, LA" with each unknown
 * part dropped: "LA", "Kenner, LA". Null when every part is unknown.
 */
export function cleanLocation(location: string | null | undefined): string | null {
  const parts = (location ?? '').split(',').map((p) => knownPlace(p)).filter((p): p is string => p !== null)
  return parts.length > 0 ? parts.join(', ') : null
}

/** "Venue, City" from the two parts, leaving out whichever is unknown; null when both are. */
export function venueAndCity(venue: string | null | undefined, city: string | null | undefined): string | null {
  const parts = [knownPlace(venue), knownPlace(city)].filter((p): p is string => p !== null)
  return parts.length > 0 ? parts.join(', ') : null
}

/** The note an event manager's list shows beside an event with no public name. */
export const NEEDS_A_NAME = 'Needs a name'
