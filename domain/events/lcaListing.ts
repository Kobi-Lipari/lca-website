// domain/events/lcaListing.ts
//
// LCA's own events among the tournament listings. The daily sync copies a
// listing from the Gulf South sheet and marks it as LCA's (is_lca) only when
// its link is one of the site's own, which means "this event has a tournament
// page here". An event of LCA's that has no such page comes through as a
// listing like any other group's, so what the site calls it is decided by its
// organizer. is_lca, the listing's address and its registration stay as the
// data has them.
//
// Plain code with no imports.

/** The association's email address. src/lib/nav.ts, which imports nothing from domain/, gives the same one, and a test holds the two equal. */
export const LCA_EMAIL = 'info@louisianachess.org'

const LCA_NAMES = new Set(['louisiana chess association', 'lca'])

/** Whether a listing's organizer is the association. */
export function isLcaOrganizer(organizer: string | null | undefined): boolean {
  return LCA_NAMES.has((organizer ?? '').trim().toLowerCase().replace(/\s+/g, ' '))
}

/** Whether LCA runs the event: one with a tournament page here, or a listing that names LCA as organizer. */
export function runByLca(event: { source?: string | null; is_lca?: number | null; organizer?: string | null }): boolean {
  return event.source === 'lca' || event.is_lca === 1 || isLcaOrganizer(event.organizer)
}

/** The contact a listing shows: the association's address for its own, in place of what the sheet holds. */
export function listingContact(organizer: string | null | undefined, contact: string | null): string | null {
  return isLcaOrganizer(organizer) ? LCA_EMAIL : contact
}

/** How to enter one of LCA's events that this site takes no registration for. */
export const LCA_REGISTER_WORDS = `Online registration is not offered for this event. To register, email ${LCA_EMAIL}.`
