// src/pages/tournamentManage/classes.ts
// Two class strings the manage page's tabs share, moved unchanged out of
// src/pages/TournamentManagePage.tsx.

export const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** A date or time box takes the focus into its parts, and a keyboard's focus there does not match focus-visible on the box, so the site's ring does not show; this draws an outline while the box holds the focus at all. */
export const DATE_RING = 'focus-within:ring-3 focus-within:ring-focus'
