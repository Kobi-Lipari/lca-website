// domain/news/clubDot.ts — the colour of a club's dot beside its name.

/** The database's default club colour (migration 0009): a club that still has it picked none. */
const DEFAULT_GOLD = '#c8a94a'
const NAVY = '#1a2744'

/** A club's own colour, or navy where it has none, an unreadable one, or still the default gold. */
export function dotColour(color: string | null): string {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return NAVY
  return color.toLowerCase() === DEFAULT_GOLD ? NAVY : color.toLowerCase()
}
