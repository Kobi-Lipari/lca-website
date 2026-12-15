// src/areas/legal/legalDates.ts
//
// The date shown as "Updated <date>" on each of the three legal pages (legalPages). It is the day the wording was last
// changed, so it is changed by hand in the same change as any edit to a page's words, never computed. The wording is a
// DRAFT until the board has read and approved it; the date to show once it has is the day of that approval.
export const LEGAL_UPDATED = {
  privacy: '2026-12-15',
  terms: '2026-12-15',
  accessibility: '2026-12-15',
} as const

export type LegalPageName = keyof typeof LEGAL_UPDATED
