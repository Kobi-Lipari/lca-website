// src/lib/eventRowWords.ts
//
// The words of the shared event row (src/components/EventRow.tsx, the eventRow switch).

/** The text tag every LCA event carries. */
export const RUN_BY_LCA = 'Run by LCA'

/** "Register" while an LCA event takes registrations, otherwise "Details". */
export function actionLabel(open: boolean): string {
  return open ? 'Register' : 'Details'
}

/** What an outside event's way to register is called, everywhere. */
export const ORGANIZER_SITE_WORDS = "Register on organizer's site"
