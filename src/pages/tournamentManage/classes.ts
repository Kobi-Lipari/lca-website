// src/pages/tournamentManage/classes.ts
// Two class strings the manage page's tabs share, moved unchanged out of
// src/pages/TournamentManagePage.tsx.

export const goldButtonClass = 'bg-lca-gold font-semibold text-brand-navy hover:bg-lca-gold/90'

/** A date or time box takes the focus into its parts, and a keyboard's focus there does not match focus-visible on the box, so the site's ring does not show; this draws an outline while the box holds the focus at all. */
export const DATE_RING = 'focus-within:ring-3 focus-within:ring-focus'

/**
 * A chosen button in a pair or a row of choices. Navy with white words in the light look; in dark mode the cards are
 * navy too, so the chosen one takes the ink colour instead and still stands out from the others.
 */
export const CHOSEN = 'border-brand-navy bg-brand-navy text-white dark:border-ink dark:bg-ink dark:text-ground'
