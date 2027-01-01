// domain/governance/records.ts
//
// The association's records as one collection: the minutes, the treasurer's
// reports, the bylaws with their amendments, and the rules the board has
// posted. What kind a stored document is, the year it is filed under, which
// bylaws are the ones in force and how the years are laid out are all read
// from the documents themselves; nothing about any year is written in here.
// The Records page (src/pages/RecordsPage.tsx), the page's own head
// (functions/about/records/[id].ts) and the sitemap read it. Plain code that
// imports nothing.

/** What these helpers need of a stored document. */
export interface RecordDoc {
  readonly id: string
  readonly category: string
  readonly title: string
  readonly doc_date: string | null
  readonly year: number | null
}

export type RecordKind = 'minutes' | 'treasurer' | 'amendments' | 'bylaws' | 'rules'

/** The kinds in the order a year lists them. */
export const RECORD_KINDS: readonly RecordKind[] = ['minutes', 'treasurer', 'amendments', 'bylaws', 'rules']

/** A document's year: its year, else the year of its date, else a four-digit year in its title, else null. */
export function yearOf(doc: Pick<RecordDoc, 'title' | 'doc_date' | 'year'>): number | null {
  if (doc.year) return doc.year
  const fromDate = /^(\d{4})-/.exec(doc.doc_date ?? '')
  if (fromDate) return Number(fromDate[1])
  const fromTitle = /\b(19|20)\d{2}\b/.exec(doc.title)
  return fromTitle ? Number(fromTitle[0]) : null
}

/** The newest first: by year, then by date. */
export const byNewest = (a: Pick<RecordDoc, 'title' | 'doc_date' | 'year'>, b: Pick<RecordDoc, 'title' | 'doc_date' | 'year'>): number =>
  (yearOf(b) ?? 0) - (yearOf(a) ?? 0) || (b.doc_date ?? '').localeCompare(a.doc_date ?? '')

/** The kind of a stored document, or null for a category the site does not show. An amendment may be filed under bylaws with "amendment" in its title. */
export function recordKind(doc: Pick<RecordDoc, 'category' | 'title'>): RecordKind | null {
  switch (doc.category) {
    case 'bylaws': return /amendment/i.test(doc.title) ? 'amendments' : 'bylaws'
    case 'amendments':
    case 'minutes':
    case 'treasurer':
    case 'rules':
      return doc.category
    default: return null
  }
}

/** The bylaws in force: the newest bylaws document that is not an amendment, or null when none is posted. */
export function currentBylaws<T extends RecordDoc>(docs: readonly T[]): T | null {
  return docs.filter((d) => recordKind(d) === 'bylaws').sort(byNewest)[0] ?? null
}

/** The address of the page that lists every record. */
export const RECORDS_PATH = '/about/records'
/** The bylaws in force keep an address of their own, with the tournament rules. */
export const BYLAWS_PATH = '/about/bylaws'

/** Where a record is read: the bylaws in force on the Bylaws page, every other on a page of its own. */
export function recordPath(doc: Pick<RecordDoc, 'id'>, current: Pick<RecordDoc, 'id'> | null): string {
  return current?.id === doc.id ? BYLAWS_PATH : `${RECORDS_PATH}/${encodeURIComponent(doc.id)}`
}

/** One line of the Year by year list: a year with its records, or a run of years with none. */
export type YearRow<T> =
  | { readonly type: 'year'; readonly year: number | null; readonly docs: readonly T[] }
  | { readonly type: 'gap'; readonly from: number; readonly to: number }

/**
 * The records by year, newest first, each year's in the order of RECORD_KINDS, with a row for each run of years between
 * the newest and the oldest that has none, and the records with no year at the end. The bylaws in force and the rules stand
 * above the list on the page, so the caller leaves them out.
 */
export function yearRows<T extends RecordDoc>(docs: readonly T[]): YearRow<T>[] {
  const order = (d: T) => RECORD_KINDS.indexOf(recordKind(d) ?? 'rules')
  const years = new Map<number | null, T[]>()
  for (const doc of docs) {
    const year = yearOf(doc)
    years.set(year, [...(years.get(year) ?? []), doc])
  }
  const rows: YearRow<T>[] = []
  const dated = [...years.keys()].filter((y): y is number => y !== null).sort((a, b) => b - a)
  dated.forEach((year, i) => {
    if (i > 0 && dated[i - 1] - year > 1) rows.push({ type: 'gap', from: year + 1, to: dated[i - 1] - 1 })
    rows.push({ type: 'year', year, docs: [...years.get(year)!].sort((a, b) => order(a) - order(b) || byNewest(b, a)) })
  })
  const undated = years.get(null)
  if (undated) rows.push({ type: 'year', year: null, docs: [...undated].sort((a, b) => order(a) - order(b)) })
  return rows
}
