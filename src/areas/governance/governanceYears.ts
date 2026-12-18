// src/areas/governance/governanceYears.ts
//
// Pure helpers for the tidied governance pages (governanceTidy): which bylaws document is the current one, which are
// amendments, and which years of minutes are missing. Everything is read from the documents themselves (their year,
// their date, their title); nothing is written in here, so a date that is not in the data is never shown.
import type { ApiGovernanceDocument } from '@/areas/governance/api'

type Doc = Pick<ApiGovernanceDocument, 'title' | 'doc_date' | 'year'>

/** A document's year: its year, else the year of its date, else a four-digit year in its title, else null. */
export function yearOf(doc: Doc): number | null {
  if (doc.year) return doc.year
  const fromDate = /^(\d{4})-/.exec(doc.doc_date ?? '')
  if (fromDate) return Number(fromDate[1])
  const fromTitle = /\b(19|20)\d{2}\b/.exec(doc.title)
  return fromTitle ? Number(fromTitle[0]) : null
}

const byNewest = (a: Doc, b: Doc) => (yearOf(b) ?? 0) - (yearOf(a) ?? 0) || (b.doc_date ?? '').localeCompare(a.doc_date ?? '')

/**
 * The bylaws page's two parts. An amendment is a document in the amendments category, or in bylaws with "amendment" in
 * its title. The current bylaws are the newest of the others; any other are listed with the history.
 */
export function splitBylaws<T extends ApiGovernanceDocument>(bylaws: readonly T[], amendmentDocs: readonly T[]): { current: T | null; history: T[] } {
  const isAmendment = (d: T) => /amendment/i.test(d.title)
  const base = bylaws.filter((d) => !isAmendment(d)).sort(byNewest)
  const history = [...bylaws.filter(isAmendment), ...amendmentDocs].sort(byNewest)
  return { current: base[0] ?? null, history: [...base.slice(1), ...history].sort(byNewest) }
}

/** The years between the oldest and the newest year of minutes that have no minutes, oldest first. */
export function missingYears(minutes: readonly Doc[]): number[] {
  const have = new Set(minutes.map(yearOf).filter((y): y is number => y !== null))
  if (have.size === 0) return []
  const from = Math.min(...have)
  const to = Math.max(...have)
  const out: number[] = []
  for (let y = from + 1; y < to; y++) if (!have.has(y)) out.push(y)
  return out
}

/** Years in words, runs joined: [2019, 2020, 2021, 2022, 2024] is "2019 to 2022 and 2024". */
export function yearsWords(years: readonly number[]): string {
  const runs: string[] = []
  for (let i = 0; i < years.length; ) {
    let j = i
    while (j + 1 < years.length && years[j + 1] === years[j] + 1) j++
    runs.push(j === i ? String(years[i]) : j === i + 1 ? `${years[i]} and ${years[j]}` : `${years[i]} to ${years[j]}`)
    i = j + 1
  }
  return runs.length <= 2 ? runs.join(' and ') : `${runs.slice(0, -1).join(', ')} and ${runs[runs.length - 1]}`
}

/** The newest minutes: the latest date, else the latest year. Null when there are none. */
export function newestMinutes<T extends Doc>(minutes: readonly T[]): T | null {
  const sorted = [...minutes].sort(byNewest)
  return sorted[0] ?? null
}
