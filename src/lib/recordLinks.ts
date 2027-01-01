// src/lib/recordLinks.ts
//
// Where other pages send a reader for the records: the Records page with
// recordsPage on, the Minutes page with it off.
import { FEATURES } from '@/lib/features'
import { PAGES } from '@/lib/pageNames'

/** The page that holds the minutes and the treasurer's reports, by its name. */
export const recordsHome = (): { name: string; path: string } => (FEATURES.recordsPage ? PAGES.records : { name: PAGES.minutes.name, path: '/about/minutes' })

/** One treasurer's report, or the list of them. */
export const reportHref = (report?: { id: string } | null): string =>
  report && FEATURES.recordsPage ? `${PAGES.records.path}/${report.id}` : `${recordsHome().path}#treasurer`
