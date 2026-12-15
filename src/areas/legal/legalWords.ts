// src/areas/legal/legalWords.ts
//
// The small shared parts of the legal pages (legalPages): the class of a link in running text and the "Updated" line.
import { formatDate } from '@/lib/format'
import { LEGAL_UPDATED, type LegalPageName } from '@/areas/legal/legalDates'

/** A link in the running text: underlined, and a 44 pixel target on its own line of text. */
export const LEGAL_LINK = 'inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4 hover:no-underline focus-visible:no-underline'

/** "Updated Tuesday, December 15, 2026". */
export function updatedWords(name: LegalPageName): string {
  return `Updated ${formatDate(LEGAL_UPDATED[name], { year: true, long: true })}`
}
